import React, { useRef, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Download, Check } from "lucide-react";
import type { AppSettings, ChartConfig } from "../types/data";
import { downloadChartAsPng } from "../lib/chartExport";
import { formatNumber } from "../lib/dataEngine";

export const CHART_PALETTES: Record<AppSettings["chartPalette"], string[]> = {
  cobalt: ["#3B82F6", "#0EA5E9", "#14B8A6", "#6366F1", "#8B5CF6", "#F59E0B", "#EC4899", "#64748B"],
  ocean: ["#0284C7", "#06B6D4", "#0D9488", "#2563EB", "#4F46E5", "#10B981", "#38BDF8", "#94A3B8"],
  slate: ["#2563EB", "#475569", "#0EA5E9", "#334155", "#60A5FA", "#64748B", "#93C5FD", "#1E293B"],
};

interface ChartRendererProps {
  config: ChartConfig;
  data: Record<string, string | number>[];
  isDark: boolean;
  palette?: AppSettings["chartPalette"];
  height?: number;
  showDownload?: boolean;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

export function ChartRenderer({
  config,
  data,
  isDark,
  palette = "cobalt",
  height = 320,
  showDownload = true,
  containerRef,
}: ChartRendererProps) {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const activeRef = containerRef ?? internalRef;
  const [downloaded, setDownloaded] = useState(false);

  const colors = CHART_PALETTES[palette] ?? CHART_PALETTES.cobalt;
  const axisColor = isDark ? "#94A3B8" : "#64748B";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(100, 116, 139, 0.16)";
  const tooltipBg = isDark ? "#0F172A" : "#FFFFFF";
  const tooltipBorder = isDark ? "#1E2E4D" : "#E2E8F0";
  const tooltipText = isDark ? "#E6EDF7" : "#0F172A";

  const handleDownload = async () => {
    const safeName = config.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "datamind_chart";
    const ok = await downloadChartAsPng(activeRef.current, safeName, {
      title: config.title,
      isDark,
    });
    if (ok) {
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 1800);
    }
  };

  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500 dark:text-slate-400">
        Not enough valid data points to render this chart configuration.
      </div>
    );
  }

  const tooltipStyle = {
    backgroundColor: tooltipBg,
    border: `1px solid ${tooltipBorder}`,
    borderRadius: "8px",
    color: tooltipText,
    fontSize: "12px",
    boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.2)",
  };

  const yLabel = config.aggregation === "count" ? "Count" : `${config.aggregation.toUpperCase()} (${config.yColumn})`;

  return (
    <div className="w-full">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {config.title}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {config.type === "scatter"
              ? `${config.xColumn} vs ${config.yColumn}`
              : config.type === "histogram"
              ? `Frequency distribution of ${config.xColumn}`
              : `${yLabel} grouped by ${config.xColumn}`}
          </p>
        </div>
        {showDownload && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {downloaded ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Download className="w-3.5 h-3.5" />}
            {downloaded ? "Saved" : "Download PNG"}
          </button>
        )}
      </div>

      <div ref={activeRef} style={{ width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          {config.type === "bar" || config.type === "histogram" ? (
            <BarChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                interval={0}
                angle={data.length > 6 ? -28 : 0}
                textAnchor={data.length > 6 ? "end" : "middle"}
                height={data.length > 6 ? 56 : 32}
                tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 12)}…` : String(v))}
              />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatNumber(Number(v), 1)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => [formatNumber(Number(val), 2), config.type === "histogram" ? "Records" : yLabel]}
              />
              <Bar
                dataKey="value"
                name={config.type === "histogram" ? "Frequency" : yLabel}
                fill={colors[0]}
                radius={[4, 4, 0, 0]}
                maxBarSize={54}
              />
            </BarChart>
          ) : config.type === "line" ? (
            <LineChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 10)}…` : String(v))}
              />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatNumber(Number(v), 1)}
              />
              <Tooltip contentStyle={tooltipStyle} formatter={(val) => [formatNumber(Number(val), 2), yLabel]} />
              <Legend wrapperStyle={{ fontSize: "12px", color: axisColor }} />
              <Line
                type="monotone"
                dataKey="value"
                name={yLabel}
                stroke={colors[0]}
                strokeWidth={2.5}
                dot={{ r: 3, fill: colors[0] }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          ) : config.type === "area" ? (
            <AreaChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <defs>
                <linearGradient id={`dmArea-${config.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={colors[0]} stopOpacity={0.32} />
                  <stop offset="95%" stopColor={colors[0]} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 10)}…` : String(v))}
              />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatNumber(Number(v), 1)}
              />
              <Tooltip contentStyle={tooltipStyle} formatter={(val) => [formatNumber(Number(val), 2), yLabel]} />
              <Area
                type="monotone"
                dataKey="value"
                name={yLabel}
                stroke={colors[0]}
                strokeWidth={2.2}
                fillOpacity={1}
                fill={`url(#dmArea-${config.id})`}
              />
            </AreaChart>
          ) : config.type === "pie" || config.type === "donut" ? (
            <PieChart>
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val) => [formatNumber(Number(val), 2), yLabel]}
              />
              <Legend wrapperStyle={{ fontSize: "12px", color: axisColor }} />
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="48%"
                innerRadius={config.type === "donut" ? "52%" : 0}
                outerRadius="78%"
                paddingAngle={config.type === "donut" ? 2 : 1}
              >
                {data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} stroke="transparent" />
                ))}
              </Pie>
            </PieChart>
          ) : (
            <ScatterChart margin={{ top: 12, right: 20, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                type="number"
                dataKey="x"
                name={config.xColumn}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                tickFormatter={(v) => formatNumber(Number(v), 1)}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={config.yColumn}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatNumber(Number(v), 1)}
              />
              <Tooltip
                cursor={{ strokeDasharray: "3 3", stroke: axisColor }}
                contentStyle={tooltipStyle}
                formatter={(val, name) => [formatNumber(Number(val), 2), String(name)]}
              />
              <Scatter name={`${config.xColumn} vs ${config.yColumn}`} data={data} fill={colors[0]} fillOpacity={0.78} />
            </ScatterChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
