import { useMemo, useState } from "react";
import { Search, ArrowUpDown, Download, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import type { AppSettings, DatasetRecord, PageId } from "../types/data";
import { formatFullNumber } from "../lib/dataEngine";
import { exportRowsToCsv, exportRowsToExcel } from "../lib/fileParser";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface ExplorerPageProps {
  dataset: DatasetRecord | null;
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
}

export function ExplorerPage({ dataset, settings, onNavigate }: ExplorerPageProps) {
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState<"records" | "schema" | "quality">("records");

  const pageSize = Math.min(100, Math.max(10, settings.previewRowLimit || 25));

  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    const q = search.trim().toLowerCase();
    let rows = dataset.rows;
    if (q) {
      rows = rows.filter((r) =>
        dataset.headers.some((h) => String(r[h] ?? "").toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      rows = [...rows].sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        const an = Number(av);
        const bn = Number(bv);
        let cmp = 0;
        if (Number.isFinite(an) && Number.isFinite(bn)) {
          cmp = an - bn;
        } else {
          cmp = String(av).localeCompare(String(bv));
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return rows;
  }, [dataset, search, sortCol, sortDir]);

  if (!dataset) {
    return (
      <EmptyDatasetState
        onUploadClick={() => onNavigate("upload")}
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortCol(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header Summary Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {dataset.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {dataset.profile.rowCount.toLocaleString("en-US")} rows · {dataset.profile.columnCount} columns · {dataset.profile.completenessPct}% complete · {dataset.profile.duplicateRowCount} duplicates
            {dataset.isDemo ? " · Demo data" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportRowsToCsv(dataset.rows, dataset.headers, dataset.name)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportRowsToExcel(dataset.rows, dataset.headers, dataset.name)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#0E172A] border border-slate-200 dark:border-[#1E2E4D] rounded-lg w-fit">
        {(
          [
            { id: "records", label: "Data Records" },
            { id: "schema", label: "Column Statistics" },
            { id: "quality", label: `Data Quality (${dataset.profile.issues.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? "bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Records Grid */}
      {activeTab === "records" && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#192642] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search across all columns…"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Showing {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredRows.length)} of {filteredRows.length.toLocaleString("en-US")} rows
            </p>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#0B1325] border-b border-slate-200 dark:border-[#192642]">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium text-slate-400 w-12">#</th>
                  {dataset.headers.map((h) => {
                    const isNum = dataset.profile.numericColumns.includes(h);
                    return (
                      <th key={h} className={`py-2.5 px-3 font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap ${isNum ? "text-right" : "text-left"}`}>
                        <button
                          type="button"
                          onClick={() => toggleSort(h)}
                          className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer ${isNum ? "flex-row-reverse" : ""}`}
                        >
                          <span>{h}</span>
                          <ArrowUpDown className={`w-3 h-3 ${sortCol === h ? "text-blue-500" : "opacity-40"}`} />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
                {visibleRows.map((row, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1;
                  return (
                    <tr key={rowNum} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                      <td className="py-2 px-3 font-mono text-slate-400 tabular-nums">{rowNum}</td>
                      {dataset.headers.map((h) => {
                        const val = row[h];
                        const isNum = dataset.profile.numericColumns.includes(h);
                        const isEmpty = val === null || val === undefined || String(val).trim() === "";
                        return (
                          <td
                            key={h}
                            className={`py-2 px-3 whitespace-nowrap max-w-[220px] truncate ${
                              isNum ? "text-right font-mono tabular-nums" : "text-left"
                            } ${isEmpty ? "text-rose-400 italic" : "text-slate-700 dark:text-slate-200"}`}
                          >
                            {isEmpty ? "null" : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-slate-200 dark:border-[#192642] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#243456] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#243456] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Tab 2: Column Statistics */}
      {activeTab === "schema" && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {dataset.profile.columns.map((col) => (
            <div
              key={col.name}
              className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {col.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {col.type} · {col.uniqueCount} unique · {col.missingCount} missing ({col.missingPct}%)
                  </p>
                </div>
              </div>

              {col.type === "numeric" ? (
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 pt-2 border-t border-slate-100 dark:border-[#192642] text-xs">
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Mean</span><span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatFullNumber(col.mean ?? 0, settings.decimalPlaces)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Median</span><span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatFullNumber(col.median ?? 0, settings.decimalPlaces)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Min</span><span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatFullNumber(col.min ?? 0, settings.decimalPlaces)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Max</span><span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatFullNumber(col.max ?? 0, settings.decimalPlaces)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Std Dev</span><span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatFullNumber(col.stdDev ?? 0, settings.decimalPlaces)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500 dark:text-slate-400">Outliers</span><span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{col.outlierCount ?? 0}</span></div>
                </div>
              ) : col.topValues && col.topValues.length > 0 ? (
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#192642]">
                  {col.topValues.slice(0, 4).map((tv) => (
                    <div key={tv.value} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-700 dark:text-slate-300 truncate">{tv.value}</span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">{tv.pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-blue-600 dark:bg-blue-500 rounded-full" style={{ width: `${Math.max(2, tv.pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : col.type === "date" ? (
                <div className="pt-2 border-t border-slate-100 dark:border-[#192642] text-xs space-y-1">
                  <p className="text-slate-600 dark:text-slate-300">Earliest: <span className="font-mono tabular-nums">{col.minDate ?? "—"}</span></p>
                  <p className="text-slate-600 dark:text-slate-300">Latest: <span className="font-mono tabular-nums">{col.maxDate ?? "—"}</span></p>
                </div>
              ) : (
                <p className="pt-2 border-t border-slate-100 dark:border-[#192642] text-xs text-slate-500 dark:text-slate-400 truncate">
                  Samples: {col.sampleValues.join(", ")}
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Tab 3: Quality Report */}
      {activeTab === "quality" && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Quality Score</p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{dataset.profile.qualityScore} / 100</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Completeness</p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{dataset.profile.completenessPct}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Missing Cells</p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{dataset.profile.totalMissingCells}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Duplicate Rows</p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{dataset.profile.duplicateRowCount}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#192642] flex items-center justify-between gap-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Detected Quality Issues
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("cleaning")}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                Fix in Data Cleaning
              </button>
            </div>
            {dataset.profile.issues.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No quality issues detected</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">All rows are complete, unique, and consistently formatted.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#192642]">
                {dataset.profile.issues.map((issue) => (
                  <div key={issue.id} className="px-6 py-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          issue.severity === "high"
                            ? "text-rose-500"
                            : issue.severity === "medium"
                            ? "text-amber-500"
                            : "text-blue-500"
                        }`}
                      />
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {issue.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Severity: {issue.severity} · Suggested: {issue.suggestedAction}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {issue.affectedRows} row{issue.affectedRows === 1 ? "" : "s"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
