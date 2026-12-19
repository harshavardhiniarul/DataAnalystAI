import { useMemo, useState } from "react";
import { Search, Trash2, History, MessageSquareText, Lightbulb, Sparkles, FileText, Upload } from "lucide-react";
import type { DatasetRecord, HistoryEntry, PageId } from "../types/data";

interface HistoryPageProps {
  history: HistoryEntry[];
  datasets: DatasetRecord[];
  onDeleteEntry: (id: string) => void;
  onClearHistory: () => void;
  onSelectDataset: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

const TYPE_META: Record<HistoryEntry["type"], { label: string; icon: React.ComponentType<{ className?: string }>; page: PageId }> = {
  chat: { label: "AI Chat", icon: MessageSquareText, page: "chat" },
  insights: { label: "Insights", icon: Lightbulb, page: "insights" },
  cleaning: { label: "Data Cleaning", icon: Sparkles, page: "cleaning" },
  report: { label: "PDF Report", icon: FileText, page: "reports" },
  upload: { label: "Upload", icon: Upload, page: "explorer" },
};

export function HistoryPage({
  history,
  datasets,
  onDeleteEntry,
  onClearHistory,
  onSelectDataset,
  onNavigate,
}: HistoryPageProps) {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | HistoryEntry["type"]>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((entry) => {
      if (filterType !== "all" && entry.type !== filterType) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.datasetName.toLowerCase().includes(q)
      );
    });
  }, [history, search, filterType]);

  return (
    <div className="space-y-5">
      {/* Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search analysis history…"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1325] rounded-lg">
            {(["all", "chat", "insights", "cleaning", "report", "upload"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === t
                    ? "bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {t === "all" ? "All" : TYPE_META[t].label}
              </button>
            ))}
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      </section>

      {/* History Feed */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-14 text-center">
            <History className="w-7 h-7 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {history.length === 0 ? "No analysis history yet" : "No matching history entries"}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              {history.length === 0
                ? "Questions, generated insights, data cleaning exports, and PDF reports are logged here automatically."
                : "Try adjusting your search query or filter."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#192642]">
            {filtered.map((entry) => {
              const meta = TYPE_META[entry.type];
              const Icon = meta.icon;
              const dsExists = datasets.some((d) => d.id === entry.datasetId);

              return (
                <div
                  key={entry.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#101C36] text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {entry.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {entry.summary}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
                        {meta.label} · {entry.datasetName} · {new Date(entry.timestamp).toLocaleString("en-US")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {dsExists && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDataset(entry.datasetId);
                          onNavigate(meta.page);
                        }}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label="Delete history entry"
                      className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
