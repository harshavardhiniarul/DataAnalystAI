import { useMemo } from "react";
import { Upload, MessageSquareText, ArrowRight, Trash2, Database, Lightbulb, FileSpreadsheet } from "lucide-react";
import type { AppSettings, DatasetRecord, HistoryEntry, InsightsReport, PageId } from "../types/data";
import { buildChartData, formatFullNumber } from "../lib/dataEngine";
import { formatBytes } from "../lib/fileParser";
import { ChartRenderer } from "../components/ChartRenderer";

interface DashboardPageProps {
  datasets: DatasetRecord[];
  activeDataset: DatasetRecord | null;
  insightsCache: Record<string, InsightsReport>;
  history: HistoryEntry[];
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
  onSelectDataset: (id: string) => void;
  onDeleteDataset: (id: string) => void;
}

export function DashboardPage({
  datasets,
  activeDataset,
  insightsCache,
  history,
  settings,
  onNavigate,
  onSelectDataset,
  onDeleteDataset,
}: DashboardPageProps) {
  const userDatasets = datasets.filter((d) => !d.isDemo);
  const usingDemoOnly = userDatasets.length === 0;

  const totalRows = useMemo(
    () => datasets.reduce((acc, d) => acc + d.profile.rowCount, 0),
    [datasets]
  );

  const totalInsightsCount = useMemo(
    () => Object.values(insightsCache).reduce((acc, rep) => acc + rep.insights.length, 0),
    [insightsCache]
  );

  const overviewChartConfig = activeDataset?.profile.recommendedCharts[0] ?? null;
  const overviewChartData = useMemo(() => {
    if (!activeDataset || !overviewChartConfig) return [];
    return buildChartData(activeDataset.rows, overviewChartConfig, activeDataset.profile);
  }, [activeDataset, overviewChartConfig]);

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner with generated midnight-navy mesh artwork */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-[#0B1325] text-white">
        <img
          src="/src/assets/images/hero_data_mesh_1797667758232.jpg"
          alt="Abstract midnight navy data topography"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-85"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#070D1A]/95 via-[#0B1325]/82 to-[#0B1325]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 px-6 py-8 sm:px-9 sm:py-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-300 mb-2">
              DataMind AI Workspace
              {usingDemoOnly && (
                <>
                  <span className="mx-2 text-blue-400/60">·</span>
                  <span className="text-amber-300">Viewing demo data</span>
                </>
              )}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              Your Data. Your Questions. Intelligent Answers.
            </h2>
            <p className="text-sm text-slate-300 mt-2.5 leading-relaxed max-w-xl">
              Upload CSV or Excel datasets for verified statistical profiling, natural language analysis, automated charts, safe data cleaning, and downloadable PDF reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("upload")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Quick Upload
            </button>
            <button
              type="button"
              onClick={() => onNavigate("chat")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-white border border-white/15 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquareText className="w-4 h-4" />
              Start AI Analysis
            </button>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {usingDemoOnly ? "Datasets Loaded (Demo)" : "Uploaded Datasets"}
          </p>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {usingDemoOnly ? datasets.length : userDatasets.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {usingDemoOnly ? "3 demo examples ready" : `${datasets.length} total incl. demos`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Records Analyzed
          </p>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatFullNumber(totalRows, 0)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Across {datasets.reduce((a, d) => a + d.profile.columnCount, 0)} columns
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Insights Generated
          </p>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {totalInsightsCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {Object.keys(insightsCache).length} dataset reports cached
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Dataset Quality
          </p>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {activeDataset ? `${activeDataset.profile.qualityScore}%` : "—"}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            {activeDataset
              ? `${activeDataset.profile.completenessPct}% complete · ${activeDataset.profile.issues.length} issue${activeDataset.profile.issues.length === 1 ? "" : "s"}`
              : "Select a dataset"}
          </p>
        </div>
      </section>

      {/* Main Split: Featured Chart + Quick Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {activeDataset ? activeDataset.name : "Dataset Spotlight"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeDataset
                  ? `${activeDataset.isDemo ? "Demo data · " : ""}${activeDataset.profile.rowCount} rows · ${activeDataset.profile.columnCount} columns`
                  : "Upload a dataset to see live trends"}
              </p>
            </div>
            {activeDataset && (
              <button
                type="button"
                onClick={() => onNavigate("visualizations")}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {activeDataset && overviewChartConfig ? (
            <ChartRenderer
              config={overviewChartConfig}
              data={overviewChartData}
              isDark={settings.theme === "dark"}
              palette={settings.chartPalette}
              height={280}
            />
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg p-6">
              <Database className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Upload your first CSV or Excel file to preview automated charts here.
              </p>
            </div>
          )}
        </div>

        {/* Recent Analysis History */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Analysis
            </h3>
            <button
              type="button"
              onClick={() => onNavigate("history")}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all
            </button>
          </div>

          {history.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <Lightbulb className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No analysis runs yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[220px]">
                Ask a question in AI Analyst Chat or generate automated insights to populate your activity log.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("insights")}
                className="mt-4 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
              >
                Generate Insights
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#192642] -mx-2">
              {history.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (datasets.some((d) => d.id === item.datasetId)) {
                      onSelectDataset(item.datasetId);
                    }
                    onNavigate(item.type === "insights" ? "insights" : item.type === "cleaning" ? "cleaning" : item.type === "report" ? "reports" : "chat");
                  }}
                  className="w-full text-left px-2 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {item.datasetName} · {new Date(item.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Datasets Table */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#192642] flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Datasets
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {usingDemoOnly
                ? "Sample demo datasets are preloaded for testing. Upload your own CSV or Excel file anytime."
                : "Select any dataset to explore records, ask questions, or export reports."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("upload")}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage Datasets
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#192642] text-left text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0B1325]/60">
                <th className="py-3 px-6">Dataset</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4 text-right">Rows</th>
                <th className="py-3 px-4 text-right">Columns</th>
                <th className="py-3 px-4 text-right">Completeness</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
              {datasets.map((ds) => {
                const isActive = ds.id === activeDataset?.id;
                return (
                  <tr
                    key={ds.id}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors ${
                      isActive ? "bg-blue-50/40 dark:bg-blue-600/5" : ""
                    }`}
                  >
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-2.5">
                        <FileSpreadsheet className="w-4 h-4 text-blue-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {ds.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {ds.fileName}
                            {ds.isDemo ? " · Demo data" : ""}
                            {isActive ? " · Active" : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 uppercase">
                      {ds.fileType}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-200">
                      {ds.profile.rowCount.toLocaleString("en-US")}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-200">
                      {ds.profile.columnCount}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-200">
                      {ds.profile.completenessPct}%
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {formatBytes(ds.fileSizeBytes)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDataset(ds.id);
                            onNavigate("explorer");
                          }}
                          className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                        >
                          Explore
                        </button>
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
                          aria-label={`Remove ${ds.name}`}
                          className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
