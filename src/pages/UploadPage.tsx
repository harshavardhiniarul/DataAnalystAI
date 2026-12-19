import React, { useRef, useState } from "react";
import { UploadCloud, FileSpreadsheet, AlertCircle, CheckCircle2, Trash2, ArrowRight, ShieldCheck } from "lucide-react";
import type { DatasetRecord, PageId } from "../types/data";
import { formatBytes, parseDataFile } from "../lib/fileParser";
import { profileDataset } from "../lib/dataEngine";

interface UploadPageProps {
  datasets: DatasetRecord[];
  activeDataset: DatasetRecord | null;
  demoTemplates: DatasetRecord[];
  onDatasetAdded: (ds: DatasetRecord) => void;
  onSelectDataset: (id: string) => void;
  onDeleteDataset: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

export function UploadPage({
  datasets,
  activeDataset,
  demoTemplates,
  onDatasetAdded,
  onSelectDataset,
  onDeleteDataset,
  onNavigate,
}: UploadPageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justUploaded, setJustUploaded] = useState<DatasetRecord | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    setError(null);
    setJustUploaded(null);
    setLoading(true);
    try {
      const parsed = await parseDataFile(file);
      const profile = profileDataset(parsed.rows, parsed.headers);
      const baseName = file.name.replace(/\.(csv|xlsx|xls)$/i, "").replace(/[_-]+/g, " ");
      const record: DatasetRecord = {
        id: `ds_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: baseName.charAt(0).toUpperCase() + baseName.slice(1),
        fileName: parsed.fileName,
        fileSizeBytes: parsed.fileSizeBytes,
        fileType: parsed.fileType,
        isDemo: false,
        uploadedAt: new Date().toISOString(),
        rows: parsed.rows,
        headers: parsed.headers,
        profile,
      };
      onDatasetAdded(record);
      setJustUploaded(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse file.");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-6">
      {/* Drag & Drop Upload Zone */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
          className={`rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors cursor-pointer ${
            dragging
              ? "border-blue-500 bg-blue-50/70 dark:bg-blue-600/10"
              : "border-slate-300 dark:border-[#243456] hover:border-blue-400 dark:hover:border-blue-500/70 hover:bg-slate-50/60 dark:hover:bg-[#101C36]/60"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xls,.xlsx"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />

          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {loading ? "Validating and profiling dataset…" : "Drop your CSV or Excel file here"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Supports .csv, .xls, and .xlsx files up to 25 MB. Original files remain unmodified.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {loading ? "Processing…" : "Browse Files"}
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            Files are parsed locally in your browser. Only aggregated statistical summaries (with PII-like columns masked) are sent to Gemini AI.
          </span>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {justUploaded && (
          <div className="mt-5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                    {justUploaded.name} uploaded and profiled
                  </p>
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 tabular-nums">
                    {justUploaded.profile.rowCount} rows · {justUploaded.profile.columnCount} columns · {justUploaded.profile.completenessPct}% complete · {justUploaded.profile.issues.length} quality issue{justUploaded.profile.issues.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate("explorer")}
                  className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/40 text-xs font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 cursor-pointer"
                >
                  Inspect Data
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("chat")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
                >
                  Ask AI Analyst
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Immediate Preview of Active Uploaded Dataset */}
      {(justUploaded || activeDataset) && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
          {(() => {
            const target = justUploaded ?? activeDataset!;
            return (
              <>
                <div className="px-6 py-4 border-b border-slate-200 dark:border-[#192642] flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Schema & Quality Preview: {target.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {target.profile.rowCount} rows · {target.profile.columnCount} columns · {target.profile.totalMissingCells} missing cells · {target.profile.duplicateRowCount} duplicate rows
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate("cleaning")}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Open Cleaning Assistant
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#192642] text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0B1325]/60">
                        <th className="py-2.5 px-6">Column Name</th>
                        <th className="py-2.5 px-4">Detected Type</th>
                        <th className="py-2.5 px-4 text-right">Non-Null</th>
                        <th className="py-2.5 px-4 text-right">Missing</th>
                        <th className="py-2.5 px-4 text-right">Unique</th>
                        <th className="py-2.5 px-6">Sample Values</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
                      {target.profile.columns.map((col) => (
                        <tr key={col.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2.5 px-6 font-medium text-slate-900 dark:text-slate-100">
                            {col.name}
                            {col.isPiiLike && (
                              <span className="ml-2 text-[11px] font-normal text-amber-600 dark:text-amber-400">
                                (Masked for AI)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono text-blue-600 dark:text-blue-400">
                            {col.type}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {col.nonNullCount}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {col.missingCount} ({col.missingPct}%)
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                            {col.uniqueCount}
                          </td>
                          <td className="py-2.5 px-6 text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                            {col.sampleValues.join(", ")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </section>
      )}

      {/* Example Demo Datasets */}
      <section className="space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Example Datasets for Testing
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Prebuilt sample datasets clearly marked as demo data so you can evaluate AI chat, insights, cleaning, and PDF reporting.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {demoTemplates.map((demo) => {
            const exists = datasets.some((d) => d.id === demo.id);
            return (
              <div
                key={demo.id}
                className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Demo data · {demo.profile.rowCount} rows · {demo.profile.columnCount} columns
                  </p>
                  <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white mt-1.5">
                    {demo.name.replace(" (Demo)", "")}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                    Columns: {demo.headers.slice(0, 5).join(", ")}
                    {demo.headers.length > 5 ? ` +${demo.headers.length - 5} more` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!exists) onDatasetAdded(demo);
                    else onSelectDataset(demo.id);
                    onNavigate("explorer");
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-[#243456] hover:bg-slate-50 dark:hover:bg-[#132140] text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                >
                  {exists ? "Open Dataset" : "Load Demo Dataset"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Manage All Loaded Datasets */}
      {datasets.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#192642]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Manage Loaded Datasets ({datasets.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#192642]">
            {datasets.map((ds) => (
              <div
                key={ds.id}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-blue-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ds.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {ds.fileName} · {ds.profile.rowCount} rows · {formatBytes(ds.fileSizeBytes)}
                      {ds.isDemo ? " · Demo data" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDataset(ds.id);
                      onNavigate("chat");
                    }}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Analyze
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDataset(ds.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
