import { useState } from "react";
import { Lightbulb, Loader2, AlertCircle, RefreshCw, TrendingUp, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { AppSettings, DatasetRecord, InsightItem, InsightsReport, PageId } from "../types/data";
import { buildProfileSummaryForInsights, formatFullNumber } from "../lib/dataEngine";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface InsightsPageProps {
  dataset: DatasetRecord | null;
  report: InsightsReport | null;
  settings: AppSettings;
  onSaveReport: (datasetId: string, report: InsightsReport) => void;
  onLogHistory: (title: string, summary: string) => void;
  onNavigate: (page: PageId) => void;
}

const CATEGORIES: { id: "all" | InsightItem["category"]; label: string }[] = [
  { id: "all", label: "All" },
  { id: "kpi", label: "KPIs" },
  { id: "performance", label: "Performance" },
  { id: "trend", label: "Trends" },
  { id: "correlation", label: "Correlations" },
  { id: "anomaly", label: "Anomalies" },
  { id: "quality", label: "Quality" },
  { id: "recommendation", label: "Actions" },
];

export function InsightsPage({
  dataset,
  report,
  settings,
  onSaveReport,
  onLogHistory,
  onNavigate,
}: InsightsPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | InsightItem["category"]>("all");

  if (!dataset) {
    return <EmptyDatasetState onUploadClick={() => onNavigate("upload")} />;
  }

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const profileSummary = buildProfileSummaryForInsights(
        dataset.profile,
        dataset.rows,
        settings.maskPiiForAi
      );
      const res = await fetch("/api/ai/generate-insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetName: dataset.name,
          profileSummary,
          speedMode: settings.speedMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to generate automated insights.");
      }

      const structured: InsightsReport = {
        datasetId: dataset.id,
        generatedAt: new Date().toISOString(),
        executiveSummary: data.executiveSummary || "",
        conclusion: data.conclusion || "",
        insights: (Array.isArray(data.insights) ? data.insights : []).map(
          (item: Omit<InsightItem, "id">, idx: number) => ({
            ...item,
            id: `ins_${Date.now()}_${idx}`,
          })
        ),
      };

      onSaveReport(dataset.id, structured);
      onLogHistory(
        `AI Insights: ${dataset.name}`,
        `Generated ${structured.insights.length} evidence-backed insights`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate insights.");
    } finally {
      setLoading(false);
    }
  };

  const numCols = dataset.profile.columns.filter((c) => c.type === "numeric");
  const filteredInsights =
    report?.insights.filter((i) => filter === "all" || i.category === filter) ?? [];

  const getSeverityIcon = (sev: InsightItem["severity"]) => {
    switch (sev) {
      case "positive":
        return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
      case "critical":
        return <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />;
      default:
        return <Info className="w-4 h-4 text-blue-500 shrink-0" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Automated AI Insights — {dataset.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Grounded strictly in verified statistical summaries. Correlations never imply causation.
            {report ? ` · Last updated ${new Date(report.generatedAt).toLocaleString("en-US")}` : ""}
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : report ? (
            <RefreshCw className="w-4 h-4" />
          ) : (
            <Lightbulb className="w-4 h-4" />
          )}
          {loading ? "Analyzing…" : report ? "Regenerate Insights" : "Generate AI Insights"}
        </button>
      </section>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Deterministic Numeric KPI Strip */}
      {numCols.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {numCols.slice(0, 4).map((col) => (
            <div key={col.name} className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {col.name} (Total / Avg)
              </p>
              <p className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {formatFullNumber(col.sum ?? 0, settings.decimalPlaces)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Avg {formatFullNumber(col.mean ?? 0, settings.decimalPlaces)} · Median {formatFullNumber(col.median ?? 0, settings.decimalPlaces)}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* AI Generated Insights Cards */}
      {report ? (
        <div className="space-y-5">
          {report.executiveSummary && (
            <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-2">
                Executive Summary
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {report.executiveSummary}
              </p>
            </section>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#0E172A] border border-slate-200 dark:border-[#1E2E4D] rounded-lg w-fit">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === c.id
                    ? "bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredInsights.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {item.category} · {item.severity}
                    </p>
                    <h4 className="font-display text-[15px] font-semibold text-slate-900 dark:text-white mt-1">
                      {item.title}
                    </h4>
                  </div>
                  {getSeverityIcon(item.severity)}
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {item.explanation}
                </p>

                <div className="pt-3 border-t border-slate-100 dark:border-[#192642] space-y-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Evidence: </span>
                    <span className="font-mono text-blue-700 dark:text-blue-300">{item.evidence}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Business Impact: </span>
                    <span className="text-slate-600 dark:text-slate-400">{item.businessImpact}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">Recommended Action: </span>
                    <span className="text-slate-700 dark:text-slate-300">{item.recommendedAction}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredInsights.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No insights under this category filter. Try selecting "All".
            </p>
          )}
        </div>
      ) : (
        <section className="rounded-xl border border-dashed border-slate-300 dark:border-[#243456] bg-white/60 dark:bg-[#0E172A]/60 p-10 text-center">
          <TrendingUp className="w-7 h-7 text-blue-500 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Ready to generate AI insights
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Click "Generate AI Insights" to interpret real KPIs, top/bottom categories, monthly trends, correlations, and IQR outliers into actionable business recommendations.
          </p>
        </section>
      )}

      {/* Deterministic Pearson Correlation Matrix */}
      {dataset.profile.correlations.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#192642]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Computed Numeric Correlations (Pearson r)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Statistical association only — correlation does not prove causation.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-[#0B1325]/60 border-b border-slate-200 dark:border-[#192642] text-left text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Column A</th>
                  <th className="py-2.5 px-4">Column B</th>
                  <th className="py-2.5 px-4 text-right">Pearson r</th>
                  <th className="py-2.5 px-4">Direction & Strength</th>
                  <th className="py-2.5 px-6 text-right">Paired Rows (n)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#192642]">
                {dataset.profile.correlations.slice(0, 12).map((corr) => (
                  <tr key={`${corr.colA}_${corr.colB}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-6 font-medium text-slate-900 dark:text-slate-100">{corr.colA}</td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{corr.colB}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                        Math.abs(corr.r) >= 0.7
                          ? "text-blue-600 dark:text-blue-400"
                          : Math.abs(corr.r) >= 0.4
                          ? "text-teal-600 dark:text-teal-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {corr.r > 0 ? `+${corr.r}` : corr.r}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-600 dark:text-slate-300">
                      {corr.strength === "none" ? "No linear link" : `${corr.strength} ${corr.direction}`}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {corr.n}
                    </td>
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
