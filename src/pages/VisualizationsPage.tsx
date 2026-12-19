import { useMemo, useState } from "react";
import { BarChart3, LineChart, PieChart, CircleDot, AreaChart, ScatterChart, Activity } from "lucide-react";
import type { AggregationType, AppSettings, ChartConfig, ChartType, DatasetRecord, PageId } from "../types/data";
import { buildChartData } from "../lib/dataEngine";
import { ChartRenderer } from "../components/ChartRenderer";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface VisualizationsPageProps {
  dataset: DatasetRecord | null;
  settings: AppSettings;
  onNavigate: (page: PageId) => void;
}

const CHART_TYPES: { id: ChartType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "bar", label: "Bar", icon: BarChart3 },
  { id: "line", label: "Line", icon: LineChart },
  { id: "area", label: "Area", icon: AreaChart },
  { id: "pie", label: "Pie", icon: PieChart },
  { id: "donut", label: "Donut", icon: CircleDot },
  { id: "scatter", label: "Scatter", icon: ScatterChart },
  { id: "histogram", label: "Histogram", icon: Activity },
];

export function VisualizationsPage({ dataset, settings, onNavigate }: VisualizationsPageProps) {
  const defaultRec = dataset?.profile.recommendedCharts[0];

  const [chartType, setChartType] = useState<ChartType>(defaultRec?.type ?? "bar");
  const [xColumn, setXColumn] = useState<string>(defaultRec?.xColumn ?? dataset?.headers[0] ?? "");
  const [yColumn, setYColumn] = useState<string>(
    defaultRec?.yColumn ?? dataset?.profile.numericColumns[0] ?? dataset?.headers[0] ?? ""
  );
  const [aggregation, setAggregation] = useState<AggregationType>(defaultRec?.aggregation ?? "sum");
  const [limit, setLimit] = useState<number>(12);
  const [customTitle, setCustomTitle] = useState<string>("");

  // Sync valid column selections when dataset switches
  const validX = dataset && dataset.headers.includes(xColumn) ? xColumn : dataset?.profile.recommendedCharts[0]?.xColumn ?? dataset?.headers[0] ?? "";
  const validY = dataset && dataset.headers.includes(yColumn) ? yColumn : dataset?.profile.numericColumns[0] ?? dataset?.headers[0] ?? "";

  const activeConfig: ChartConfig = useMemo(() => {
    const autoTitle =
      chartType === "scatter"
        ? `${validX} vs ${validY}`
        : chartType === "histogram"
        ? `Distribution of ${validX}`
        : `${aggregation === "count" ? "Record Count" : `${aggregation.toUpperCase()} of ${validY}`} by ${validX}`;
    return {
      id: "studio_custom",
      type: chartType,
      title: customTitle.trim() || autoTitle,
      xColumn: validX,
      yColumn: validY,
      aggregation,
      limit,
    };
  }, [chartType, validX, validY, aggregation, limit, customTitle]);

  const chartData = useMemo(() => {
    if (!dataset) return [];
    return buildChartData(dataset.rows, activeConfig, dataset.profile);
  }, [dataset, activeConfig]);

  if (!dataset) {
    return <EmptyDatasetState onUploadClick={() => onNavigate("upload")} />;
  }

  const applyPreset = (preset: ChartConfig) => {
    setChartType(preset.type);
    setXColumn(preset.xColumn);
    setYColumn(preset.yColumn);
    setAggregation(preset.aggregation);
    setLimit(preset.limit ?? 12);
    setCustomTitle(preset.title);
  };

  return (
    <div className="space-y-6">
      {/* AI-Recommended Presets */}
      {dataset.profile.recommendedCharts.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recommended Views for {dataset.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Automatically selected based on detected column types and correlations. Click any card to load it.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dataset.profile.recommendedCharts.slice(0, 4).map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => applyPreset(rec)}
                className="text-left rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] hover:border-blue-500 dark:hover:border-blue-500 p-4 transition-colors cursor-pointer"
              >
                <p className="text-xs text-blue-600 dark:text-blue-400 capitalize font-medium">
                  {rec.type} chart
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1 line-clamp-1">
                  {rec.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {rec.reason}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Chart Studio */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Sidebar */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Chart Type
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {CHART_TYPES.map((ct) => {
                const Icon = ct.icon;
                const active = chartType === ct.id;
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => setChartType(ct.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-500"
                        : "border-slate-200 dark:border-[#243456] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{ct.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {chartType === "histogram" ? "Numeric Column" : chartType === "scatter" ? "X-Axis (Numeric)" : "X-Axis / Category"}
              </label>
              <select
                value={validX}
                onChange={(e) => {
                  setXColumn(e.target.value);
                  setCustomTitle("");
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {(chartType === "scatter" || chartType === "histogram"
                  ? dataset.profile.numericColumns
                  : dataset.headers
                ).map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>

            {chartType !== "histogram" && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {chartType === "scatter" ? "Y-Axis (Numeric)" : "Metric Column (Y-Axis)"}
                </label>
                <select
                  value={validY}
                  onChange={(e) => {
                    setYColumn(e.target.value);
                    setCustomTitle("");
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {(chartType === "scatter" ? dataset.profile.numericColumns : dataset.headers).map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </select>
              </div>
            )}

            {chartType !== "scatter" && chartType !== "histogram" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Aggregation
                  </label>
                  <select
                    value={aggregation}
                    onChange={(e) => {
                      setAggregation(e.target.value as AggregationType);
                      setCustomTitle("");
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <option value="sum">Sum</option>
                    <option value="avg">Average</option>
                    <option value="count">Count</option>
                    <option value="median">Median</option>
                    <option value="min">Minimum</option>
                    <option value="max">Maximum</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Max Categories
                  </label>
                  <select
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <option value={5}>Top 5</option>
                    <option value={8}>Top 8</option>
                    <option value={12}>Top 12</option>
                    <option value={20}>Top 20</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Chart Title (Optional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Auto-generated from axes"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Live Canvas */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6">
          <ChartRenderer
            config={activeConfig}
            data={chartData}
            isDark={settings.theme === "dark"}
            palette={settings.chartPalette}
            height={410}
            showDownload
          />
        </div>
      </section>
    </div>
  );
}
