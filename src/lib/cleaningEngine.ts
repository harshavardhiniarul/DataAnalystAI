import type { CleaningPreview, DataRow, DatasetProfile, QualityIssue } from "../types/data";
import { parseDateValue, parseNumericValue } from "./dataEngine";

function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) => {
      if (word.length <= 2 && word === word.toUpperCase()) return word; // keep acronyms like US, UK, AI
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function previewCleaningRule(
  rows: DataRow[],
  headers: string[],
  profile: DatasetProfile,
  issue: QualityIssue
): CleaningPreview {
  const samples: CleaningPreview["samples"] = [];
  let affectedCount = 0;

  if (issue.actionType === "remove_duplicates") {
    const seen = new Set<string>();
    rows.forEach((r, idx) => {
      const sig = headers.map((h) => String(r[h] ?? "").trim()).join("||");
      if (seen.has(sig)) {
        affectedCount++;
        if (samples.length < 5) {
          samples.push({
            rowIndex: idx + 1,
            column: "Entire Row",
            before: headers.slice(0, 3).map((h) => String(r[h] ?? "")).join(" · "),
            after: "[Removed duplicate]",
          });
        }
      } else {
        seen.add(sig);
      }
    });
    return {
      issueId: issue.id,
      affectedCount,
      samples,
      summary: `Will remove ${affectedCount} exact duplicate row${affectedCount === 1 ? "" : "s"}, keeping first occurrence.`,
    };
  }

  const col = issue.column;
  if (!col) {
    return { issueId: issue.id, affectedCount: 0, samples: [], summary: "No column specified." };
  }
  const colProfile = profile.columns.find((c) => c.name === col);

  switch (issue.actionType) {
    case "fill_median":
    case "fill_mean": {
      const fillVal = issue.actionType === "fill_median" ? colProfile?.median ?? 0 : colProfile?.mean ?? 0;
      rows.forEach((r, idx) => {
        if (r[col] === null || r[col] === undefined || String(r[col]).trim() === "") {
          affectedCount++;
          if (samples.length < 5) {
            samples.push({
              rowIndex: idx + 1,
              column: col,
              before: "(empty)",
              after: String(fillVal),
            });
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will fill ${affectedCount} missing cells in "${col}" with ${fillVal} (${issue.actionType === "fill_median" ? "median" : "mean"}).`,
      };
    }

    case "fill_mode":
    case "fill_unknown": {
      const fillVal =
        issue.actionType === "fill_mode" ? colProfile?.topValues?.[0]?.value ?? "Unknown" : "Unknown";
      rows.forEach((r, idx) => {
        if (r[col] === null || r[col] === undefined || String(r[col]).trim() === "") {
          affectedCount++;
          if (samples.length < 5) {
            samples.push({ rowIndex: idx + 1, column: col, before: "(empty)", after: fillVal });
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will fill ${affectedCount} missing cells in "${col}" with "${fillVal}".`,
      };
    }

    case "trim_whitespace": {
      rows.forEach((r, idx) => {
        const v = r[col];
        if (typeof v === "string") {
          const cleaned = v.trim().replace(/\s{2,}/g, " ");
          if (cleaned !== v) {
            affectedCount++;
            if (samples.length < 5) {
              samples.push({
                rowIndex: idx + 1,
                column: col,
                before: `"${v}"`,
                after: `"${cleaned}"`,
              });
            }
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will trim outer/repeated spaces in ${affectedCount} cells of "${col}".`,
      };
    }

    case "title_case": {
      rows.forEach((r, idx) => {
        const v = r[col];
        if (typeof v === "string" && v.trim() !== "") {
          const cleaned = toTitleCase(v);
          if (cleaned !== v) {
            affectedCount++;
            if (samples.length < 5) {
              samples.push({ rowIndex: idx + 1, column: col, before: v, after: cleaned });
            }
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will standardize capitalization in ${affectedCount} cells of "${col}".`,
      };
    }

    case "parse_numeric": {
      rows.forEach((r, idx) => {
        const v = r[col];
        if (typeof v === "string" && v.trim() !== "") {
          const num = parseNumericValue(v);
          if (num !== null && String(num) !== v) {
            affectedCount++;
            if (samples.length < 5) {
              samples.push({ rowIndex: idx + 1, column: col, before: v, after: String(num) });
            }
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will convert ${affectedCount} formatted numeric strings in "${col}" to plain numbers.`,
      };
    }

    case "standardize_date": {
      rows.forEach((r, idx) => {
        const v = r[col];
        if (typeof v === "string" && v.trim() !== "") {
          const d = parseDateValue(v);
          if (d) {
            const iso = d.toISOString().slice(0, 10);
            if (iso !== v.trim()) {
              affectedCount++;
              if (samples.length < 5) {
                samples.push({ rowIndex: idx + 1, column: col, before: v, after: iso });
              }
            }
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will format ${affectedCount} dates in "${col}" as ISO YYYY-MM-DD.`,
      };
    }

    case "cap_outliers": {
      const q1 = colProfile?.q1 ?? 0;
      const q3 = colProfile?.q3 ?? 0;
      const iqr = colProfile?.iqr ?? 0;
      const lower = Number((q1 - 1.5 * iqr).toFixed(2));
      const upper = Number((q3 + 1.5 * iqr).toFixed(2));
      rows.forEach((r, idx) => {
        const n = parseNumericValue(r[col]);
        if (n !== null && (n < lower || n > upper)) {
          affectedCount++;
          if (samples.length < 5) {
            samples.push({
              rowIndex: idx + 1,
              column: col,
              before: String(n),
              after: String(n < lower ? lower : upper),
            });
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will cap ${affectedCount} outlier(s) in "${col}" to IQR fence [${lower}, ${upper}].`,
      };
    }

    case "drop_missing": {
      rows.forEach((r, idx) => {
        if (r[col] === null || r[col] === undefined || String(r[col]).trim() === "") {
          affectedCount++;
          if (samples.length < 5) {
            samples.push({ rowIndex: idx + 1, column: col, before: "(empty)", after: "[Row dropped]" });
          }
        }
      });
      return {
        issueId: issue.id,
        affectedCount,
        samples,
        summary: `Will drop ${affectedCount} row(s) missing a value in "${col}".`,
      };
    }
  }
}

export function applyAcceptedCleaningRules(
  originalRows: DataRow[],
  headers: string[],
  profile: DatasetProfile,
  acceptedIssues: QualityIssue[]
): { cleanedRows: DataRow[]; changesApplied: number } {
  // Never mutate original dataset! Clone every row object first.
  let workingRows: DataRow[] = originalRows.map((r) => ({ ...r }));
  let changesApplied = 0;

  // Apply cell-level normalization before deduplication so newly matched duplicates are caught
  const nonDedupIssues = acceptedIssues.filter((i) => i.actionType !== "remove_duplicates");
  const dedupIssues = acceptedIssues.filter((i) => i.actionType === "remove_duplicates");

  for (const issue of nonDedupIssues) {
    const col = issue.column;
    if (!col) continue;
    const colProfile = profile.columns.find((c) => c.name === col);

    if (issue.actionType === "drop_missing") {
      const before = workingRows.length;
      workingRows = workingRows.filter((r) => r[col] !== null && r[col] !== undefined && String(r[col]).trim() !== "");
      changesApplied += before - workingRows.length;
      continue;
    }

    for (const r of workingRows) {
      const val = r[col];
      switch (issue.actionType) {
        case "trim_whitespace":
          if (typeof val === "string") {
            const cleaned = val.trim().replace(/\s{2,}/g, " ");
            if (cleaned !== val) {
              r[col] = cleaned;
              changesApplied++;
            }
          }
          break;
        case "title_case":
          if (typeof val === "string" && val.trim() !== "") {
            const cleaned = toTitleCase(val);
            if (cleaned !== val) {
              r[col] = cleaned;
              changesApplied++;
            }
          }
          break;
        case "parse_numeric":
          if (typeof val === "string" && val.trim() !== "") {
            const n = parseNumericValue(val);
            if (n !== null) {
              r[col] = n;
              changesApplied++;
            }
          }
          break;
        case "standardize_date":
          if (typeof val === "string" && val.trim() !== "") {
            const d = parseDateValue(val);
            if (d) {
              const iso = d.toISOString().slice(0, 10);
              if (iso !== val) {
                r[col] = iso;
                changesApplied++;
              }
            }
          }
          break;
        case "fill_median":
          if (val === null || val === undefined || String(val).trim() === "") {
            r[col] = colProfile?.median ?? 0;
            changesApplied++;
          }
          break;
        case "fill_mean":
          if (val === null || val === undefined || String(val).trim() === "") {
            r[col] = colProfile?.mean ?? 0;
            changesApplied++;
          }
          break;
        case "fill_mode":
          if (val === null || val === undefined || String(val).trim() === "") {
            r[col] = colProfile?.topValues?.[0]?.value ?? "Unknown";
            changesApplied++;
          }
          break;
        case "fill_unknown":
          if (val === null || val === undefined || String(val).trim() === "") {
            r[col] = "Unknown";
            changesApplied++;
          }
          break;
        case "cap_outliers": {
          const n = parseNumericValue(val);
          const q1 = colProfile?.q1 ?? 0;
          const q3 = colProfile?.q3 ?? 0;
          const iqr = colProfile?.iqr ?? 0;
          if (n !== null && iqr > 0) {
            const lower = Number((q1 - 1.5 * iqr).toFixed(2));
            const upper = Number((q3 + 1.5 * iqr).toFixed(2));
            if (n < lower) {
              r[col] = lower;
              changesApplied++;
            } else if (n > upper) {
              r[col] = upper;
              changesApplied++;
            }
          }
          break;
        }
      }
    }
  }

  if (dedupIssues.length > 0) {
    const seen = new Set<string>();
    const deduped: DataRow[] = [];
    for (const r of workingRows) {
      const sig = headers.map((h) => String(r[h] ?? "").trim()).join("||");
      if (seen.has(sig)) {
        changesApplied++;
      } else {
        seen.add(sig);
        deduped.push(r);
      }
    }
    workingRows = deduped;
  }

  return { cleanedRows: workingRows, changesApplied };
}
