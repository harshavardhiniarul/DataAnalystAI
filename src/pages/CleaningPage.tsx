import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, Check, X, Download, Eye, Loader2, CheckCircle2, AlertCircle, Save } from "lucide-react";
import type { DataRow, DatasetRecord, PageId, QualityIssue } from "../types/data";
import { applyAcceptedCleaningRules, previewCleaningRule } from "../lib/cleaningEngine";
import { profileDataset } from "../lib/dataEngine";
import { exportRowsToCsv, exportRowsToExcel } from "../lib/fileParser";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface CleaningPageProps {
  dataset: DatasetRecord | null;
  speedMode?: "fast" | "balanced" | "deep";
  onSaveCleanedDataset: (ds: DatasetRecord) => void;
  onLogHistory: (title: string, summary: string) => void;
  onNavigate: (page: PageId) => void;
}

export function CleaningPage({
  dataset,
  speedMode = "fast",
  onSaveCleanedDataset,
  onLogHistory,
  onNavigate,
}: CleaningPageProps) {
  const [issues, setIssues] = useState<QualityIssue[]>([]);
  const [previewIssueId, setPreviewIssueId] = useState<string | null>(null);
  const [aiAssessment, setAiAssessment] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [cleanedSnapshot, setCleanedSnapshot] = useState<{
    rows: DataRow[];
    changesApplied: number;
    newQualityScore: number;
    newCompleteness: number;
    newDuplicates: number;
    changedCells: { rowIndex: number; col: string }[];
  } | null>(null);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const snapshotRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (dataset) {
      setIssues(dataset.profile.issues.map((i) => ({ ...i })));
      setPreviewIssueId(null);
      setAiAssessment(null);
      setAiError(null);
      setCleanedSnapshot(null);
      setActionHint(null);
      // Preserve confirmation banner when auto-switching to a freshly saved cleaned dataset
      if (!dataset.cleanedFromName) {
        setSavedNotice(null);
      }
    }
  }, [dataset?.id]);

  const acceptedIssues = useMemo(
    () => issues.filter((i) => i.status === "accepted"),
    [issues]
  );

  if (!dataset) {
    return <EmptyDatasetState onUploadClick={() => onNavigate("upload")} />;
  }

  const setIssueStatus = (id: string, status: QualityIssue["status"]) => {
    setIssues((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)));
    setCleanedSnapshot(null);
    setActionHint(null);
    setSavedNotice(null);
  };

  const handleAcceptSafeDefaults = () => {
    setIssues((prev) =>
      prev.map((i) => ({
        ...i,
        status: i.type === "outlier" ? "pending" : "accepted",
      }))
    );
    setCleanedSnapshot(null);
    setActionHint(null);
  };

  const handleAskAiAdvisor = async () => {
    if (issues.length === 0) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/ai/cleaning-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetName: dataset.name,
          speedMode,
          issues: issues.map((i) => ({
            id: i.id,
            type: i.type,
            column: i.column,
            affectedRows: i.affectedRows,
            description: i.description,
            suggestedAction: i.suggestedAction,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to fetch AI cleaning suggestions.");
      setAiAssessment(data.overallAssessment || null);
      const recs = Array.isArray(data.recommendations) ? data.recommendations : [];
      setIssues((prev) =>
        prev.map((issue) => {
          const match = recs.find((r: { issueId: string }) => r.issueId === issue.id);
          if (!match) return issue;
          return {
            ...issue,
            aiPriority: match.priority,
            aiRationale: match.rationale,
            aiRiskNote: match.riskNote,
          };
        })
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to load AI suggestions.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyRules = () => {
    if (acceptedIssues.length === 0) {
      setActionHint("Accept at least one cleaning suggestion above (or click \"Accept Safe Fixes\") before previewing the cleaned snapshot.");
      return;
    }
    setActionHint(null);
    const { cleanedRows, changesApplied } = applyAcceptedCleaningRules(
      dataset.rows,
      dataset.headers,
      dataset.profile,
      acceptedIssues
    );

    // Track first 10 rows with cell-level changes for visual highlighting
    const changedCells: { rowIndex: number; col: string }[] = [];
    const previewCount = Math.min(10, cleanedRows.length, dataset.rows.length);
    for (let r = 0; r < previewCount; r++) {
      for (const h of dataset.headers) {
        if (String(dataset.rows[r]?.[h] ?? "") !== String(cleanedRows[r]?.[h] ?? "")) {
          changedCells.push({ rowIndex: r, col: h });
        }
      }
    }

    const newProfile = profileDataset(cleanedRows, dataset.headers);
    setCleanedSnapshot({
      rows: cleanedRows,
      changesApplied,
      newQualityScore: newProfile.qualityScore,
      newCompleteness: newProfile.completenessPct,
      newDuplicates: newProfile.duplicateRowCount,
      changedCells,
    });
    setSavedNotice(null);

    // Smoothly scroll snapshot panel into view so the result is immediately visible
    requestAnimationFrame(() => {
      setTimeout(() => {
        snapshotRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 40);
    });
  };

  const handleSaveAsNewDataset = () => {
    if (!cleanedSnapshot) return;
    const newProfile = profileDataset(cleanedSnapshot.rows, dataset.headers);
    const cleanedDs: DatasetRecord = {
      id: `ds_clean_${Date.now()}`,
      name: `${dataset.name.replace(" (Demo)", "")} (Cleaned)`,
      fileName: `cleaned_${dataset.fileName}`,
      fileSizeBytes: dataset.fileSizeBytes,
      fileType: dataset.fileType === "demo" ? "csv" : dataset.fileType,
      isDemo: dataset.isDemo,
      uploadedAt: new Date().toISOString(),
      rows: cleanedSnapshot.rows,
      headers: [...dataset.headers],
      profile: newProfile,
      parentDatasetId: dataset.id,
      cleanedFromName: dataset.name,
    };
    onSaveCleanedDataset(cleanedDs);
    onLogHistory(
      `Cleaned: ${dataset.name}`,
      `Applied ${acceptedIssues.length} rule(s) (${cleanedSnapshot.changesApplied} edits). Quality improved from ${dataset.profile.qualityScore} to ${newProfile.qualityScore}.`
    );
    setSavedNotice(`Saved "${cleanedDs.name}" as a new dataset. The original remains untouched.`);
  };

  const activePreview = previewIssueId
    ? (() => {
        const target = issues.find((i) => i.id === previewIssueId);
        return target ? previewCleaningRule(dataset.rows, dataset.headers, dataset.profile, target) : null;
      })()
    : null;

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Data Cleaning Assistant — {dataset.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Quality Score: {dataset.profile.qualityScore}/100 · {dataset.profile.completenessPct}% complete · {dataset.profile.duplicateRowCount} duplicate rows · Original dataset is never modified.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {issues.length > 0 && (
            <>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAskAiAdvisor()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-600/15 text-blue-700 dark:text-blue-300 text-xs font-medium hover:bg-blue-100 dark:hover:bg-blue-600/25 transition-colors cursor-pointer"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Get AI Guidance
              </button>
              <button
                type="button"
                onClick={handleAcceptSafeDefaults}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Accept Safe Fixes
              </button>
            </>
          )}
        </div>
      </section>

      {aiError && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-sm text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {savedNotice}
          </span>
          <button
            type="button"
            onClick={() => onNavigate("explorer")}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect in Explorer
          </button>
        </div>
      )}

      {aiAssessment && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-600/10 p-4 text-sm text-slate-800 dark:text-slate-200">
          <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1">
            AI Quality Engineering Assessment
          </p>
          <p className="leading-relaxed text-xs sm:text-sm">{aiAssessment}</p>
        </div>
      )}

      {issues.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-12 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            This dataset looks spotless
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            No missing values, exact duplicates, whitespace glitches, or casing inconsistencies were found.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {issues.map((issue) => {
            const isExpanded = previewIssueId === issue.id;
            return (
              <div
                key={issue.id}
                className={`rounded-xl border bg-white dark:bg-[#0E172A] p-5 transition-colors ${
                  issue.status === "accepted"
                    ? "border-emerald-300 dark:border-emerald-500/40"
                    : issue.status === "rejected"
                    ? "border-slate-200 dark:border-[#1E2E4D] opacity-65"
                    : "border-slate-200 dark:border-[#1E2E4D]"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {issue.type.replace("_", " ")} · Severity: {issue.severity}
                      {issue.aiPriority ? ` · AI Priority: ${issue.aiPriority}` : ""}
                      {" · "}
                      <span className="font-mono tabular-nums">{issue.affectedRows} rows</span>
                    </p>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {issue.description}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Suggested fix: {issue.suggestedAction}
                    </p>
                    {issue.aiRationale && (
                      <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                        AI Rationale: {issue.aiRationale} {issue.aiRiskNote ? `(${issue.aiRiskNote})` : ""}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewIssueId(isExpanded ? null : issue.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isExpanded ? "Hide Preview" : "Preview"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIssueStatus(issue.id, issue.status === "accepted" ? "pending" : "accepted")}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        issue.status === "accepted"
                          ? "bg-emerald-600 text-white"
                          : "border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {issue.status === "accepted" ? "Accepted" : "Accept"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIssueStatus(issue.id, issue.status === "rejected" ? "pending" : "rejected")}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        issue.status === "rejected"
                          ? "bg-slate-700 text-white"
                          : "border border-slate-200 dark:border-[#243456] text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      {issue.status === "rejected" ? "Rejected" : "Reject"}
                    </button>
                  </div>
                </div>

                {/* Live Diff Preview */}
                {isExpanded && activePreview && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#192642] space-y-2.5">
                    <p className="text-xs text-slate-600 dark:text-slate-300">{activePreview.summary}</p>
                    {activePreview.samples.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-[#192642]">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-[#0B1325] text-left text-slate-500 dark:text-slate-400">
                              <th className="py-2 px-3">Row</th>
                              <th className="py-2 px-3">Column</th>
                              <th className="py-2 px-3">Before</th>
                              <th className="py-2 px-3">After</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
                            {activePreview.samples.map((s, i) => (
                              <tr key={i}>
                                <td className="py-1.5 px-3 font-mono tabular-nums text-slate-500">{s.rowIndex}</td>
                                <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300">{s.column}</td>
                                <td className="py-1.5 px-3 font-mono text-rose-600 dark:text-rose-400">{s.before}</td>
                                <td className="py-1.5 px-3 font-mono text-emerald-600 dark:text-emerald-400">{s.after}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Apply Action Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                <span className="font-semibold tabular-nums">{acceptedIssues.length}</span> of{" "}
                <span className="tabular-nums">{issues.length}</span> cleaning suggestions accepted.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {acceptedIssues.length === 0 && (
                  <button
                    type="button"
                    onClick={handleAcceptSafeDefaults}
                    className="px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Accept Safe Fixes
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleApplyRules}
                  className={`px-4 py-2.5 rounded-lg text-white text-sm font-medium transition-colors cursor-pointer ${
                    acceptedIssues.length === 0
                      ? "bg-blue-600/60 hover:bg-blue-600/80"
                      : "bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  Preview Cleaned Snapshot
                </button>
              </div>
            </div>
            {actionHint && (
              <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 pt-1">
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{actionHint}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Cleaned Snapshot Result & Exports */}
      {cleanedSnapshot && (
        <section
          ref={snapshotRef}
          className="scroll-mt-20 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-white dark:bg-[#0E172A] overflow-hidden"
        >
          <div className="p-6 bg-emerald-50/70 dark:bg-emerald-500/10 border-b border-emerald-200 dark:border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-emerald-900 dark:text-emerald-200">
                Cleaned Snapshot Ready ({cleanedSnapshot.changesApplied} edit{cleanedSnapshot.changesApplied === 1 ? "" : "s"} applied)
              </h3>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-1 tabular-nums">
                Quality Score: {dataset.profile.qualityScore} → {cleanedSnapshot.newQualityScore} · Completeness: {dataset.profile.completenessPct}% → {cleanedSnapshot.newCompleteness}% · Duplicates: {dataset.profile.duplicateRowCount} → {cleanedSnapshot.newDuplicates} · Rows: {dataset.profile.rowCount} → {cleanedSnapshot.rows.length}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveAsNewDataset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save as New Dataset
              </button>
              <button
                type="button"
                onClick={() => exportRowsToCsv(cleanedSnapshot.rows, dataset.headers, `cleaned_${dataset.name}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 text-xs font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => exportRowsToExcel(cleanedSnapshot.rows, dataset.headers, `cleaned_${dataset.name}`)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 text-xs font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Excel
              </button>
            </div>
          </div>

          {/* Sample preview table of cleaned data */}
          <div className="overflow-x-auto">
            <div className="px-6 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-[#192642]">
              Previewing first {Math.min(10, cleanedSnapshot.rows.length)} of {cleanedSnapshot.rows.length.toLocaleString("en-US")} cleaned rows (modified cells highlighted in green).
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0B1325] border-b border-slate-200 dark:border-[#192642] text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-4 w-10">#</th>
                  {dataset.headers.map((h) => (
                    <th key={h} className="py-2 px-3 font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
                {cleanedSnapshot.rows.slice(0, 10).map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-400">{rIdx + 1}</td>
                    {dataset.headers.map((h) => {
                      const changed = cleanedSnapshot.changedCells.some(
                        (c) => c.rowIndex === rIdx && c.col === h
                      );
                      const val = row[h];
                      const isEmpty = val === null || val === undefined || String(val).trim() === "";
                      return (
                        <td
                          key={h}
                          className={`py-2 px-3 whitespace-nowrap max-w-[200px] truncate ${
                            changed
                              ? "bg-emerald-100/70 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 font-medium"
                              : isEmpty
                              ? "text-slate-400 italic"
                              : "text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {isEmpty ? "null" : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
