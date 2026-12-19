import type {
  AggregationType,
  AnalysisOperation,
  ChartConfig,
  ColumnProfile,
  ColumnType,
  ComputedResult,
  CorrelationPair,
  DataRow,
  DatasetProfile,
  QualityIssue,
} from "../types/data";

const PII_NAME_REGEX = /(email|e-mail|phone|mobile|ssn|social_security|passport|credit_card|card_number|password|secret|address|street|zip|postal|full_name|first_name|last_name|customer_name)/i;
const ID_NAME_REGEX = /(^id$|_id$|\bid\b|uuid|order_no|order_number|invoice|sku|code$)/i;
const DATE_NAME_REGEX = /(date|month|year|time|day|created|updated|quarter|period)/i;

export function parseNumericValue(val: unknown): number | null {
  if (val === null || val === undefined || val === "" || typeof val === "boolean") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const str = String(val).trim();
  if (!str) return null;
  // Strip currency symbols, commas, percent sign carefully
  const cleaned = str.replace(/[$€£¥,\s]/g, "").replace(/%$/, "");
  if (!/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function isFormattedNumericString(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const s = val.trim();
  if (!s) return false;
  if (/^[$€£¥]/.test(s) || /%$/.test(s) || /,/.test(s)) {
    return parseNumericValue(s) !== null;
  }
  return false;
}

export function parseDateValue(val: unknown): Date | null {
  if (val === null || val === undefined || val === "" || typeof val === "number" || typeof val === "boolean") return null;
  const s = String(val).trim();
  if (!s || s.length < 6) return null;
  // Avoid falsely treating simple codes as dates
  if (!/[-\/\s,]/.test(s) && !/^\d{4}$/.test(s)) return null;
  if (/^\d{4}-\d{2}$/.test(s)) {
    const d = new Date(`${s}-01T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return d;
}

export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(decimals)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(decimals)}M`;
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  return value.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(decimals, 2),
    maximumFractionDigits: decimals,
  });
}

export function formatFullNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "—";
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computePearsonCorrelation(xs: number[], ys: number[]): { r: number; n: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return { r: 0, n };
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return { r: 0, n };
  return { r: Number((num / den).toFixed(4)), n };
}

function detectColumnType(name: string, values: (string | number | boolean | null | undefined)[]): ColumnType {
  const nonNull = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
  if (nonNull.length === 0) return "text";

  const sample = nonNull.slice(0, 300);
  const uniqueSet = new Set(nonNull.map((v) => String(v).trim().toLowerCase()));
  const uniqueRatio = uniqueSet.size / nonNull.length;

  // Booleans
  const boolSet = new Set(["true", "false", "yes", "no", "0", "1"]);
  const boolMatches = sample.filter((v) => boolSet.has(String(v).trim().toLowerCase())).length;
  if (boolMatches / sample.length >= 0.95 && uniqueSet.size <= 2) {
    const hasAlpha = sample.some((v) => /[a-z]/i.test(String(v)));
    if (hasAlpha) return "boolean";
  }

  // Dates
  const dateMatches = sample.filter((v) => parseDateValue(v) !== null).length;
  if (dateMatches / sample.length >= 0.8 || (DATE_NAME_REGEX.test(name) && dateMatches / sample.length >= 0.5)) {
    return "date";
  }

  // Numeric
  const numericMatches = sample.filter((v) => parseNumericValue(v) !== null).length;
  if (numericMatches / sample.length >= 0.8) {
    if (ID_NAME_REGEX.test(name) && uniqueRatio > 0.9) return "id";
    return "numeric";
  }

  // ID strings
  if (ID_NAME_REGEX.test(name) && uniqueRatio > 0.85) {
    return "id";
  }

  // Categorical vs free text
  if (uniqueSet.size <= 50 || uniqueRatio < 0.35) {
    return "categorical";
  }

  return "text";
}

export function profileDataset(rows: DataRow[], headers: string[]): DatasetProfile {
  const rowCount = rows.length;
  const columnCount = headers.length;
  let totalMissingCells = 0;

  // Exact duplicate row count
  const seenRowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const r of rows) {
    const sig = headers.map((h) => String(r[h] ?? "").trim()).join("||");
    if (seenRowSignatures.has(sig)) duplicateRowCount++;
    else seenRowSignatures.add(sig);
  }

  const columns: ColumnProfile[] = [];
  const numericColumns: string[] = [];
  const categoricalColumns: string[] = [];
  const dateColumns: string[] = [];
  const booleanColumns: string[] = [];
  const piiColumns: string[] = [];

  for (const name of headers) {
    const rawValues = rows.map((r) => r[name]);
    let missingCount = 0;
    const nonNullStrings: string[] = [];
    let whitespaceIssueCount = 0;
    let numericStringCount = 0;

    for (const v of rawValues) {
      if (v === null || v === undefined || String(v).trim() === "") {
        missingCount++;
      } else {
        const s = String(v);
        if (s !== s.trim() || /\s{2,}/.test(s)) whitespaceIssueCount++;
        if (isFormattedNumericString(v)) numericStringCount++;
        nonNullStrings.push(s.trim());
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = rowCount - missingCount;
    const missingPct = rowCount > 0 ? Number(((missingCount / rowCount) * 100).toFixed(1)) : 0;
    const uniqueSet = new Set(nonNullStrings);
    const lowerMap = new Map<string, Set<string>>();
    for (const s of nonNullStrings) {
      const k = s.toLowerCase();
      if (!lowerMap.has(k)) lowerMap.set(k, new Set());
      lowerMap.get(k)!.add(s);
    }
    let hasCasingIssues = false;
    for (const variants of lowerMap.values()) {
      if (variants.size > 1) {
        hasCasingIssues = true;
        break;
      }
    }

    const type = detectColumnType(name, rawValues);
    const isPiiLike = PII_NAME_REGEX.test(name);
    if (isPiiLike) piiColumns.push(name);

    const profile: ColumnProfile = {
      name,
      type,
      isPiiLike,
      nonNullCount,
      missingCount,
      missingPct,
      uniqueCount: uniqueSet.size,
      sampleValues: isPiiLike
        ? ["[MASKED]"]
        : Array.from(uniqueSet).slice(0, 5),
      hasWhitespaceIssues: whitespaceIssueCount > 0,
      hasCasingIssues: hasCasingIssues && type === "categorical",
      numericStringCount,
    };

    if (type === "numeric") {
      numericColumns.push(name);
      const nums = rawValues.map((v) => parseNumericValue(v)).filter((n): n is number => n !== null);
      if (nums.length > 0) {
        const sorted = [...nums].sort((a, b) => a - b);
        const sum = nums.reduce((a, b) => a + b, 0);
        const mean = sum / nums.length;
        const variance = nums.reduce((acc, n) => acc + (n - mean) ** 2, 0) / nums.length;
        const stdDev = Math.sqrt(variance);
        const q1 = quantile(sorted, 0.25);
        const median = quantile(sorted, 0.5);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lowerFence = q1 - 1.5 * iqr;
        const upperFence = q3 + 1.5 * iqr;
        const outlierCount = iqr > 0 ? nums.filter((n) => n < lowerFence || n > upperFence).length : 0;

        profile.sum = Number(sum.toFixed(2));
        profile.mean = Number(mean.toFixed(2));
        profile.median = Number(median.toFixed(2));
        profile.stdDev = Number(stdDev.toFixed(2));
        profile.min = Number(sorted[0].toFixed(2));
        profile.max = Number(sorted[sorted.length - 1].toFixed(2));
        profile.q1 = Number(q1.toFixed(2));
        profile.q3 = Number(q3.toFixed(2));
        profile.iqr = Number(iqr.toFixed(2));
        profile.outlierCount = outlierCount;
      }
    } else if (type === "categorical") {
      categoricalColumns.push(name);
      const counts = new Map<string, number>();
      for (const s of nonNullStrings) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
      profile.topValues = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([value, count]) => ({
          value,
          count,
          pct: nonNullCount > 0 ? Number(((count / nonNullCount) * 100).toFixed(1)) : 0,
        }));
    } else if (type === "date") {
      dateColumns.push(name);
      const dates = rawValues
        .map((v) => parseDateValue(v))
        .filter((d): d is Date => d !== null)
        .sort((a, b) => a.getTime() - b.getTime());
      if (dates.length > 0) {
        profile.minDate = dates[0].toISOString().slice(0, 10);
        profile.maxDate = dates[dates.length - 1].toISOString().slice(0, 10);
      }
    } else if (type === "boolean") {
      booleanColumns.push(name);
      const counts = new Map<string, number>();
      for (const s of nonNullStrings) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
      profile.topValues = Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([value, count]) => ({
          value,
          count,
          pct: nonNullCount > 0 ? Number(((count / nonNullCount) * 100).toFixed(1)) : 0,
        }));
    }

    columns.push(profile);
  }

  // Pairwise Pearson correlations for numeric columns
  const correlations: CorrelationPair[] = [];
  for (let i = 0; i < numericColumns.length; i++) {
    for (let j = i + 1; j < numericColumns.length; j++) {
      const colA = numericColumns[i];
      const colB = numericColumns[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const a = parseNumericValue(row[colA]);
        const b = parseNumericValue(row[colB]);
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      const { r, n } = computePearsonCorrelation(xs, ys);
      const absR = Math.abs(r);
      const strength = absR >= 0.7 ? "strong" : absR >= 0.4 ? "moderate" : absR >= 0.2 ? "weak" : "none";
      const direction = r > 0.15 ? "positive" : r < -0.15 ? "negative" : "neutral";
      correlations.push({ colA, colB, r, strength, direction, n });
    }
  }
  correlations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  // Build deterministic quality issues list
  const issues = detectQualityIssues(rows, columns, duplicateRowCount);

  const totalCells = rowCount * columnCount;
  const missingCellPct = totalCells > 0 ? Number(((totalMissingCells / totalCells) * 100).toFixed(1)) : 0;
  const completenessPct = Number((100 - missingCellPct).toFixed(1));

  // Quality score penalty formula (transparent & deterministic)
  const dupPenalty = rowCount > 0 ? Math.min(20, (duplicateRowCount / rowCount) * 100) : 0;
  const missPenalty = Math.min(35, missingCellPct * 2.2);
  const formatPenalty = Math.min(
    15,
    issues.filter((i) => i.type === "whitespace" || i.type === "casing" || i.type === "numeric_format").length * 3.5
  );
  const qualityScore = Math.max(0, Math.round(100 - dupPenalty - missPenalty - formatPenalty));

  const recommendedCharts = generateRecommendedCharts(columns, numericColumns, categoricalColumns, dateColumns, correlations);

  return {
    rowCount,
    columnCount,
    duplicateRowCount,
    totalMissingCells,
    missingCellPct,
    completenessPct,
    qualityScore,
    numericColumns,
    categoricalColumns,
    dateColumns,
    booleanColumns,
    piiColumns,
    columns,
    correlations,
    issues,
    recommendedCharts,
  };
}

function detectQualityIssues(rows: DataRow[], columns: ColumnProfile[], duplicateRowCount: number): QualityIssue[] {
  const issues: QualityIssue[] = [];

  if (duplicateRowCount > 0) {
    issues.push({
      id: "dup_rows",
      type: "duplicate",
      severity: duplicateRowCount / Math.max(1, rows.length) > 0.05 ? "high" : "medium",
      column: null,
      affectedRows: duplicateRowCount,
      description: `${duplicateRowCount} exact duplicate row${duplicateRowCount === 1 ? "" : "s"} detected across all columns.`,
      suggestedAction: "Remove exact duplicate records while keeping the first occurrence.",
      actionType: "remove_duplicates",
      status: "pending",
    });
  }

  for (const col of columns) {
    if (col.missingCount > 0) {
      const isNumeric = col.type === "numeric";
      issues.push({
        id: `missing_${col.name}`,
        type: "missing",
        severity: col.missingPct >= 10 ? "high" : col.missingPct >= 3 ? "medium" : "low",
        column: col.name,
        affectedRows: col.missingCount,
        description: `"${col.name}" has ${col.missingCount} missing value${col.missingCount === 1 ? "" : "s"} (${col.missingPct}%).`,
        suggestedAction: isNumeric
          ? `Impute missing values using median (${col.median ?? 0}).`
          : `Fill missing entries with mode ("${col.topValues?.[0]?.value ?? "Unknown"}") or "Unknown".`,
        actionType: isNumeric ? "fill_median" : "fill_mode",
        status: "pending",
      });
    }

    if (col.hasWhitespaceIssues) {
      const count = rows.filter((r) => {
        const v = r[col.name];
        return typeof v === "string" && (v !== v.trim() || /\s{2,}/.test(v));
      }).length;
      if (count > 0) {
        issues.push({
          id: `ws_${col.name}`,
          type: "whitespace",
          severity: "low",
          column: col.name,
          affectedRows: count,
          description: `"${col.name}" contains leading, trailing, or repeated spaces in ${count} cell${count === 1 ? "" : "s"}.`,
          suggestedAction: "Trim outer spaces and collapse repeated internal whitespace.",
          actionType: "trim_whitespace",
          status: "pending",
        });
      }
    }

    if (col.hasCasingIssues) {
      const seen = new Map<string, Set<string>>();
      for (const r of rows) {
        const v = r[col.name];
        if (v !== null && v !== undefined && String(v).trim() !== "") {
          const s = String(v).trim();
          const k = s.toLowerCase();
          if (!seen.has(k)) seen.set(k, new Set());
          seen.get(k)!.add(s);
        }
      }
      const inconsistentGroups = Array.from(seen.values()).filter((set) => set.size > 1);
      const count = rows.filter((r) => {
        const v = r[col.name];
        if (typeof v !== "string") return false;
        const set = seen.get(v.trim().toLowerCase());
        return set && set.size > 1;
      }).length;
      if (count > 0) {
        issues.push({
          id: `case_${col.name}`,
          type: "casing",
          severity: "medium",
          column: col.name,
          affectedRows: count,
          description: `"${col.name}" has inconsistent capitalization across ${inconsistentGroups.length} category value${inconsistentGroups.length === 1 ? "" : "s"} (e.g., ${Array.from(inconsistentGroups[0]).slice(0, 3).join(" vs ")}).`,
          suggestedAction: "Standardize values to consistent Title Case.",
          actionType: "title_case",
          status: "pending",
        });
      }
    }

    if (col.type === "numeric" && (col.numericStringCount ?? 0) > 0) {
      issues.push({
        id: `numfmt_${col.name}`,
        type: "numeric_format",
        severity: "low",
        column: col.name,
        affectedRows: col.numericStringCount ?? 0,
        description: `"${col.name}" has ${col.numericStringCount} formatted numeric strings (currency/comma symbols).`,
        suggestedAction: "Convert formatted text strings into clean numeric values.",
        actionType: "parse_numeric",
        status: "pending",
      });
    }

    if (col.type === "numeric" && (col.outlierCount ?? 0) > 0) {
      issues.push({
        id: `outlier_${col.name}`,
        type: "outlier",
        severity: "low",
        column: col.name,
        affectedRows: col.outlierCount ?? 0,
        description: `"${col.name}" has ${col.outlierCount} statistical outlier${col.outlierCount === 1 ? "" : "s"} outside the 1.5×IQR fence.`,
        suggestedAction: "Optionally cap extreme outliers at the IQR fence bounds (review carefully before applying).",
        actionType: "cap_outliers",
        status: "pending",
      });
    }
  }

  return issues;
}

export function generateRecommendedCharts(
  _columns: ColumnProfile[],
  numericCols: string[],
  catCols: string[],
  dateCols: string[],
  correlations: CorrelationPair[]
): ChartConfig[] {
  const recs: ChartConfig[] = [];
  const primaryNum = numericCols[0];
  const secondaryNum = numericCols[1];
  const primaryCat = catCols[0];
  const secondaryCat = catCols[1];
  const primaryDate = dateCols[0];

  if (primaryDate && primaryNum) {
    recs.push({
      id: "rec_trend",
      type: "area",
      title: `${primaryNum} Trend Over Time`,
      xColumn: primaryDate,
      yColumn: primaryNum,
      aggregation: "sum",
      reason: "Time-series view highlights seasonality and growth trajectory.",
    });
  }

  if (primaryCat && primaryNum) {
    recs.push({
      id: "rec_bar",
      type: "bar",
      title: `Total ${primaryNum} by ${primaryCat}`,
      xColumn: primaryCat,
      yColumn: primaryNum,
      aggregation: "sum",
      limit: 10,
      reason: "Bar chart cleanly compares category magnitudes.",
    });
  }

  if (secondaryCat && primaryNum) {
    recs.push({
      id: "rec_donut",
      type: "donut",
      title: `Share of ${primaryNum} by ${secondaryCat}`,
      xColumn: secondaryCat,
      yColumn: primaryNum,
      aggregation: "sum",
      limit: 6,
      reason: "Donut chart reveals proportional share across segments.",
    });
  } else if (primaryCat) {
    recs.push({
      id: "rec_pie",
      type: "pie",
      title: `Record Distribution by ${primaryCat}`,
      xColumn: primaryCat,
      yColumn: primaryCat,
      aggregation: "count",
      limit: 6,
      reason: "Pie chart summarizes record counts per category.",
    });
  }

  if (correlations.length > 0) {
    const top = correlations[0];
    recs.push({
      id: "rec_scatter",
      type: "scatter",
      title: `${top.colA} vs ${top.colB} (r = ${top.r})`,
      xColumn: top.colA,
      yColumn: top.colB,
      aggregation: "avg",
      reason: "Scatter plot visualizes relationship strength and outliers.",
    });
  } else if (primaryNum && secondaryNum) {
    recs.push({
      id: "rec_scatter",
      type: "scatter",
      title: `${primaryNum} vs ${secondaryNum}`,
      xColumn: primaryNum,
      yColumn: secondaryNum,
      aggregation: "avg",
      reason: "Scatter plot inspects relationship between numeric metrics.",
    });
  }

  if (primaryNum) {
    recs.push({
      id: "rec_hist",
      type: "histogram",
      title: `Distribution of ${primaryNum}`,
      xColumn: primaryNum,
      yColumn: primaryNum,
      aggregation: "count",
      reason: "Histogram exposes skewness, peaks, and outlier tails.",
    });
  }

  return recs;
}

export function buildSchemaSummaryForAi(profile: DatasetProfile, rows: DataRow[], maskPii = true) {
  return {
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    duplicateRowCount: profile.duplicateRowCount,
    completenessPct: profile.completenessPct,
    qualityScore: profile.qualityScore,
    numericColumns: profile.numericColumns,
    categoricalColumns: profile.categoricalColumns,
    dateColumns: profile.dateColumns,
    booleanColumns: profile.booleanColumns,
    columns: profile.columns.map((c) => ({
      name: c.name,
      type: c.type,
      missingCount: c.missingCount,
      missingPct: c.missingPct,
      uniqueCount: c.uniqueCount,
      min: c.min,
      max: c.max,
      mean: c.mean,
      median: c.median,
      sum: c.sum,
      stdDev: c.stdDev,
      outlierCount: c.outlierCount,
      minDate: c.minDate,
      maxDate: c.maxDate,
      topValues: maskPii && c.isPiiLike ? [] : c.topValues?.slice(0, 6),
      sampleValues: maskPii && c.isPiiLike ? ["[MASKED]"] : c.sampleValues.slice(0, 4),
    })),
    topCorrelations: profile.correlations.slice(0, 8),
    qualityIssuesCount: profile.issues.length,
    sampleRowsPreviewCount: Math.min(rows.length, 3),
  };
}

function aggregateValues(nums: number[], agg: AggregationType): number {
  if (nums.length === 0) return 0;
  switch (agg) {
    case "count":
      return nums.length;
    case "sum":
      return nums.reduce((a, b) => a + b, 0);
    case "avg":
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    case "min":
      return Math.min(...nums);
    case "max":
      return Math.max(...nums);
    case "median": {
      const sorted = [...nums].sort((a, b) => a - b);
      return quantile(sorted, 0.5);
    }
    default:
      return nums.reduce((a, b) => a + b, 0);
  }
}

export function buildChartData(
  rows: DataRow[],
  config: ChartConfig,
  profile: DatasetProfile
): Record<string, string | number>[] {
  const { type, xColumn, yColumn, aggregation, limit = 15 } = config;
  if (!xColumn) return [];

  if (type === "histogram") {
    const nums = rows.map((r) => parseNumericValue(r[xColumn])).filter((n): n is number => n !== null);
    if (nums.length === 0) return [];
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    if (min === max) return [{ name: formatFullNumber(min, 1), value: nums.length }];
    const bins = Math.min(12, Math.max(5, Math.ceil(Math.sqrt(nums.length))));
    const width = (max - min) / bins;
    const counts = new Array(bins).fill(0);
    for (const n of nums) {
      let idx = Math.floor((n - min) / width);
      if (idx >= bins) idx = bins - 1;
      counts[idx]++;
    }
    return counts.map((count, i) => {
      const start = min + i * width;
      const end = start + width;
      return {
        name: `${formatNumber(start, 1)}–${formatNumber(end, 1)}`,
        value: count,
      };
    });
  }

  if (type === "scatter") {
    const pts: Record<string, string | number>[] = [];
    const step = Math.max(1, Math.floor(rows.length / 250));
    for (let i = 0; i < rows.length; i += step) {
      const x = parseNumericValue(rows[i][xColumn]);
      const y = parseNumericValue(rows[i][yColumn]);
      if (x !== null && y !== null) {
        pts.push({
          x: Number(x.toFixed(2)),
          y: Number(y.toFixed(2)),
          name: `Row ${i + 1}`,
        });
      }
    }
    return pts;
  }

  // Group by xColumn (normalize dates to YYYY-MM if high-cardinality date column)
  const isDate = profile.dateColumns.includes(xColumn);
  const groups = new Map<string, number[]>();
  const rowCounts = new Map<string, number>();

  for (const row of rows) {
    const rawX = row[xColumn];
    if (rawX === null || rawX === undefined || String(rawX).trim() === "") continue;
    let key = String(rawX).trim();
    if (isDate) {
      const d = parseDateValue(rawX);
      if (d) {
        key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      }
    }
    rowCounts.set(key, (rowCounts.get(key) ?? 0) + 1);
    if (!groups.has(key)) groups.set(key, []);
    if (aggregation !== "count" && yColumn) {
      const num = parseNumericValue(row[yColumn]);
      if (num !== null) groups.get(key)!.push(num);
    }
  }

  const series = Array.from(groups.entries()).map(([name, nums]) => {
    const val = aggregation === "count" ? rowCounts.get(name) ?? 0 : aggregateValues(nums, aggregation);
    return {
      name,
      value: Number(val.toFixed(2)),
      count: rowCounts.get(name) ?? 0,
    };
  });

  if (isDate || type === "line" || type === "area") {
    series.sort((a, b) => a.name.localeCompare(b.name));
    return series.slice(0, Math.max(limit, 24));
  }

  series.sort((a, b) => b.value - a.value);
  return series.slice(0, limit);
}

function matchColumn(candidate: string | undefined, available: string[]): string | undefined {
  if (!candidate) return undefined;
  if (available.includes(candidate)) return candidate;
  const lower = candidate.toLowerCase();
  return available.find((c) => c.toLowerCase() === lower);
}

export function executeAnalysisOperation(
  op: AnalysisOperation,
  rows: DataRow[],
  headers: string[],
  profile: DatasetProfile
): ComputedResult {
  const agg: AggregationType = op.aggregation ?? "sum";
  const limit = Math.min(20, Math.max(3, op.limit ?? 10));
  const sortDir = op.sortDir ?? "desc";

  // Optional pre-filtering
  let workingRows = rows;
  const fCol = matchColumn(op.filterColumn, headers);
  if (fCol && op.filterOperator && op.filterValue !== undefined) {
    workingRows = rows.filter((r) => {
      const raw = r[fCol];
      if (raw === null || raw === undefined) return false;
      const numRaw = parseNumericValue(raw);
      const numTarget = parseNumericValue(op.filterValue);
      switch (op.filterOperator) {
        case "equals":
          return String(raw).trim().toLowerCase() === String(op.filterValue).trim().toLowerCase();
        case "neq":
          return String(raw).trim().toLowerCase() !== String(op.filterValue).trim().toLowerCase();
        case "contains":
          return String(raw).toLowerCase().includes(String(op.filterValue).toLowerCase());
        case "gt":
          return numRaw !== null && numTarget !== null && numRaw > numTarget;
        case "gte":
          return numRaw !== null && numTarget !== null && numRaw >= numTarget;
        case "lt":
          return numRaw !== null && numTarget !== null && numRaw < numTarget;
        case "lte":
          return numRaw !== null && numTarget !== null && numRaw <= numTarget;
        default:
          return true;
      }
    });
  }

  switch (op.type) {
    case "summary":
    case "explain_dataset": {
      const metrics = [
        { label: "Total Rows", value: profile.rowCount.toLocaleString("en-US") },
        { label: "Columns", value: `${profile.columnCount} (${profile.numericColumns.length} numeric, ${profile.categoricalColumns.length} categorical)` },
        { label: "Completeness", value: `${profile.completenessPct}%` },
        { label: "Duplicate Rows", value: profile.duplicateRowCount.toLocaleString("en-US") },
      ];
      const tableRows = profile.columns
        .filter((c) => !c.isPiiLike)
        .slice(0, 12)
        .map((c) => [
          c.name,
          c.type,
          `${c.missingCount} (${c.missingPct}%)`,
          c.type === "numeric" ? `${formatFullNumber(c.mean ?? 0)} avg / ${formatFullNumber(c.sum ?? 0)} sum` : `${c.uniqueCount} unique`,
        ]);
      return {
        operation: op,
        summary: `Dataset has ${profile.rowCount} rows, ${profile.columnCount} columns, ${profile.completenessPct}% completeness, and ${profile.duplicateRowCount} exact duplicate rows.`,
        metrics,
        table: {
          title: "Column Overview",
          columns: ["Column", "Type", "Missing", "Key Metric"],
          rows: tableRows,
        },
      };
    }

    case "data_quality": {
      return {
        operation: op,
        summary: `Data quality score is ${profile.qualityScore}/100 with ${profile.totalMissingCells} missing cells (${profile.missingCellPct}%), ${profile.duplicateRowCount} exact duplicates, and ${profile.issues.length} flagged issues.`,
        metrics: [
          { label: "Quality Score", value: `${profile.qualityScore}/100` },
          { label: "Completeness", value: `${profile.completenessPct}%` },
          { label: "Missing Cells", value: String(profile.totalMissingCells) },
          { label: "Duplicates", value: String(profile.duplicateRowCount) },
        ],
        table: {
          title: "Detected Data Quality Issues",
          columns: ["Issue Type", "Column", "Affected Rows", "Severity"],
          rows: profile.issues.slice(0, 10).map((i) => [i.type, i.column ?? "All Columns", i.affectedRows, i.severity]),
        },
      };
    }

    case "filter_count": {
      const pct = rows.length > 0 ? ((workingRows.length / rows.length) * 100).toFixed(1) : "0";
      const metricCol = matchColumn(op.metric, profile.numericColumns);
      const metrics = [
        { label: "Matching Rows", value: workingRows.length.toLocaleString("en-US") },
        { label: "Share of Dataset", value: `${pct}%` },
      ];
      if (metricCol) {
        const vals = workingRows.map((r) => parseNumericValue(r[metricCol])).filter((n): n is number => n !== null);
        metrics.push({ label: `${agg.toUpperCase()} (${metricCol})`, value: formatFullNumber(aggregateValues(vals, agg)) });
      }
      return {
        operation: op,
        summary: `${workingRows.length} rows (${pct}% of total ${rows.length}) match the filter condition.`,
        metrics,
      };
    }

    case "correlation": {
      const colA = matchColumn(op.metric, profile.numericColumns);
      const colB = matchColumn(op.secondaryMetric, profile.numericColumns);
      if (colA && colB && colA !== colB) {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const r of workingRows) {
          const a = parseNumericValue(r[colA]);
          const b = parseNumericValue(r[colB]);
          if (a !== null && b !== null) {
            xs.push(a);
            ys.push(b);
          }
        }
        const { r, n } = computePearsonCorrelation(xs, ys);
        return {
          operation: op,
          summary: `Pearson correlation between ${colA} and ${colB} is r = ${r} across n = ${n} paired records (note: correlation does not imply causation).`,
          metrics: [
            { label: "Pearson r", value: String(r) },
            { label: "Paired Records", value: String(n) },
            { label: "Strength", value: Math.abs(r) >= 0.7 ? "Strong" : Math.abs(r) >= 0.4 ? "Moderate" : "Weak" },
          ],
        };
      }
      return {
        operation: op,
        summary: `Top ${Math.min(8, profile.correlations.length)} numeric correlations computed across ${profile.numericColumns.length} numeric columns.`,
        metrics: profile.correlations.slice(0, 3).map((c) => ({
          label: `${c.colA} vs ${c.colB}`,
          value: `r = ${c.r} (${c.strength})`,
        })),
        table: {
          title: "Numeric Correlation Pairs",
          columns: ["Column A", "Column B", "Pearson r", "Strength", "n"],
          rows: profile.correlations.slice(0, 10).map((c) => [c.colA, c.colB, c.r, c.strength, c.n]),
        },
      };
    }

    case "outlier_detection": {
      const metricCol = matchColumn(op.metric, profile.numericColumns) ?? profile.numericColumns[0];
      if (!metricCol) {
        return {
          operation: op,
          summary: "No numeric columns available for outlier detection.",
          metrics: [],
        };
      }
      const colProf = profile.columns.find((c) => c.name === metricCol);
      const q1 = colProf?.q1 ?? 0;
      const q3 = colProf?.q3 ?? 0;
      const iqr = colProf?.iqr ?? 0;
      const lower = Number((q1 - 1.5 * iqr).toFixed(2));
      const upper = Number((q3 + 1.5 * iqr).toFixed(2));
      const outliers = workingRows
        .map((r, idx) => ({ idx, val: parseNumericValue(r[metricCol]), label: String(r[profile.categoricalColumns[0] ?? headers[0]] ?? `Row ${idx + 1}`) }))
        .filter((x): x is { idx: number; val: number; label: string } => x.val !== null && (x.val < lower || x.val > upper))
        .sort((a, b) => Math.abs(b.val - (colProf?.median ?? 0)) - Math.abs(a.val - (colProf?.median ?? 0)));

      return {
        operation: op,
        summary: `Detected ${outliers.length} statistical outlier(s) in "${metricCol}" outside IQR bounds [${lower}, ${upper}].`,
        metrics: [
          { label: "Outlier Count", value: String(outliers.length) },
          { label: "Lower Fence", value: formatFullNumber(lower) },
          { label: "Upper Fence", value: formatFullNumber(upper) },
          { label: "Median", value: formatFullNumber(colProf?.median ?? 0) },
        ],
        table: {
          title: `Top Outliers in ${metricCol}`,
          columns: ["Row", "Identifier", metricCol, "Bound Violated"],
          rows: outliers.slice(0, 10).map((o) => [
            o.idx + 1,
            o.label,
            formatFullNumber(o.val),
            o.val > upper ? `Above ${formatFullNumber(upper)}` : `Below ${formatFullNumber(lower)}`,
          ]),
        },
      };
    }

    case "distribution": {
      const targetCol = matchColumn(op.metric, headers) ?? matchColumn(op.groupBy, headers) ?? profile.numericColumns[0];
      if (!targetCol) {
        return { operation: op, summary: "No column selected for distribution analysis.", metrics: [] };
      }
      const isNum = profile.numericColumns.includes(targetCol);
      const data = buildChartData(
        workingRows,
        {
          id: "dist",
          type: isNum ? "histogram" : "bar",
          title: `Distribution of ${targetCol}`,
          xColumn: targetCol,
          yColumn: targetCol,
          aggregation: "count",
          limit,
        },
        profile
      );
      const colProf = profile.columns.find((c) => c.name === targetCol);
      return {
        operation: op,
        summary: `Computed distribution for "${targetCol}" across ${colProf?.nonNullCount ?? workingRows.length} non-null records.`,
        metrics: isNum
          ? [
              { label: "Mean", value: formatFullNumber(colProf?.mean ?? 0) },
              { label: "Median", value: formatFullNumber(colProf?.median ?? 0) },
              { label: "Std Dev", value: formatFullNumber(colProf?.stdDev ?? 0) },
              { label: "Range", value: `${formatFullNumber(colProf?.min ?? 0)} – ${formatFullNumber(colProf?.max ?? 0)}` },
            ]
          : [{ label: "Unique Values", value: String(colProf?.uniqueCount ?? 0) }],
        chartData: data,
        table: {
          title: `${targetCol} Distribution`,
          columns: ["Bucket / Category", "Count"],
          rows: data.map((d) => [d.name, d.value]),
        },
      };
    }

    case "trend_over_time":
    case "group_aggregate":
    case "top_n":
    case "compare_categories":
    default: {
      const groupCol =
        op.type === "trend_over_time"
          ? matchColumn(op.groupBy, profile.dateColumns) ?? profile.dateColumns[0] ?? matchColumn(op.groupBy, headers)
          : matchColumn(op.groupBy, headers) ?? profile.categoricalColumns[0] ?? headers[0];

      const metricCol = matchColumn(op.metric, profile.numericColumns) ?? profile.numericColumns[0];

      if (!groupCol) {
        return { operation: op, summary: "No valid grouping column found.", metrics: [] };
      }

      const isDate = profile.dateColumns.includes(groupCol);
      const bucketMap = new Map<string, number[]>();
      const countMap = new Map<string, number>();

      for (const r of workingRows) {
        const rawG = r[groupCol];
        if (rawG === null || rawG === undefined || String(rawG).trim() === "") continue;
        let key = String(rawG).trim();
        if (isDate) {
          const d = parseDateValue(rawG);
          if (d) key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
        }
        countMap.set(key, (countMap.get(key) ?? 0) + 1);
        if (!bucketMap.has(key)) bucketMap.set(key, []);
        if (metricCol && agg !== "count") {
          const n = parseNumericValue(r[metricCol]);
          if (n !== null) bucketMap.get(key)!.push(n);
        }
      }

      const results = Array.from(bucketMap.entries()).map(([name, nums]) => {
        const count = countMap.get(name) ?? 0;
        const val = !metricCol || agg === "count" ? count : aggregateValues(nums, agg);
        return { name, value: Number(val.toFixed(2)), count };
      });

      if (op.type === "trend_over_time" && isDate) {
        results.sort((a, b) => a.name.localeCompare(b.name));
      } else {
        results.sort((a, b) => (sortDir === "asc" ? a.value - b.value : b.value - a.value));
      }

      const sliced = op.type === "trend_over_time" ? results : results.slice(0, limit);
      const totalVal = results.reduce((acc, r) => acc + r.value, 0);
      const peak = [...results].sort((a, b) => b.value - a.value)[0];
      const low = [...results].sort((a, b) => a.value - b.value)[0];

      const metricLabel = !metricCol || agg === "count" ? "Record Count" : `${agg.toUpperCase()} of ${metricCol}`;
      const metrics: { label: string; value: string }[] = [
        { label: "Groups Analyzed", value: String(results.length) },
      ];
      if (peak) metrics.push({ label: "Highest", value: `${peak.name} (${formatFullNumber(peak.value)})` });
      if (low && results.length > 1) metrics.push({ label: "Lowest", value: `${low.name} (${formatFullNumber(low.value)})` });
      if (agg === "sum" || agg === "count") {
        metrics.push({ label: "Total", value: formatFullNumber(totalVal) });
      }

      return {
        operation: op,
        summary: `${metricLabel} grouped by ${groupCol} across ${results.length} groups. Highest: ${peak ? `${peak.name} (${formatFullNumber(peak.value)})` : "N/A"}. Lowest: ${low ? `${low.name} (${formatFullNumber(low.value)})` : "N/A"}.`,
        metrics,
        chartData: sliced.map((s) => ({ name: s.name, value: s.value, count: s.count })),
        table: {
          title: `${metricLabel} by ${groupCol}`,
          columns: [groupCol, metricLabel, "Rows"],
          rows: sliced.map((s) => [s.name, formatFullNumber(s.value), s.count]),
        },
      };
    }
  }
}

export function buildProfileSummaryForInsights(profile: DatasetProfile, rows: DataRow[], maskPii = true) {
  const numStats = profile.columns
    .filter((c) => c.type === "numeric")
    .map((c) => ({
      name: c.name,
      sum: c.sum,
      mean: c.mean,
      median: c.median,
      stdDev: c.stdDev,
      min: c.min,
      max: c.max,
      q1: c.q1,
      q3: c.q3,
      outlierCount: c.outlierCount,
      missingPct: c.missingPct,
    }));

  const catBreakdowns: Record<string, { value: string; sum?: number; avg?: number; count: number }[]> = {};
  const primaryNum = profile.numericColumns[0];

  for (const catCol of profile.categoricalColumns.slice(0, 4)) {
    const colProf = profile.columns.find((c) => c.name === catCol);
    if (maskPii && colProf?.isPiiLike) continue;
    const map = new Map<string, number[]>();
    const counts = new Map<string, number>();
    for (const r of rows) {
      const k = r[catCol] === null || r[catCol] === undefined ? "" : String(r[catCol]).trim();
      if (!k) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
      if (primaryNum) {
        const n = parseNumericValue(r[primaryNum]);
        if (n !== null) {
          if (!map.has(k)) map.set(k, []);
          map.get(k)!.push(n);
        }
      }
    }
    catBreakdowns[catCol] = Array.from(counts.entries())
      .map(([value, count]) => {
        const vals = map.get(value) ?? [];
        const sum = vals.reduce((a, b) => a + b, 0);
        return {
          value,
          count,
          sum: primaryNum ? Number(sum.toFixed(2)) : undefined,
          avg: primaryNum && vals.length ? Number((sum / vals.length).toFixed(2)) : undefined,
        };
      })
      .sort((a, b) => (b.sum ?? b.count) - (a.sum ?? a.count))
      .slice(0, 6);
  }

  let timeTrend: { period: string; value: number; count: number }[] = [];
  if (profile.dateColumns.length > 0 && primaryNum) {
    const dCol = profile.dateColumns[0];
    const data = buildChartData(
      rows,
      {
        id: "t",
        type: "line",
        title: "Trend",
        xColumn: dCol,
        yColumn: primaryNum,
        aggregation: "sum",
        limit: 24,
      },
      profile
    );
    timeTrend = data.map((d) => ({ period: String(d.name), value: Number(d.value), count: Number(d.count ?? 0) }));
  }

  return {
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    duplicateRowCount: profile.duplicateRowCount,
    missingCellPct: profile.missingCellPct,
    completenessPct: profile.completenessPct,
    qualityScore: profile.qualityScore,
    primaryMetric: primaryNum ?? null,
    numericStats: numStats,
    categoryBreakdowns: catBreakdowns,
    monthlyTrend: timeTrend,
    correlations: profile.correlations.slice(0, 8),
    qualityIssues: profile.issues.map((i) => ({
      type: i.type,
      column: i.column,
      affectedRows: i.affectedRows,
      severity: i.severity,
    })),
  };
}
