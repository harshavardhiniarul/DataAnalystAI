import React, { useMemo, useRef, useState } from "react";
import { Download, Loader2, FileJson, Lightbulb } from "lucide-react";
import type { AppSettings, DatasetRecord, InsightsReport, PageId } from "../types/data";
import { buildChartData, formatFullNumber } from "../lib/dataEngine";
import { exportChartSvgToPngDataUrl } from "../lib/chartExport";
import { generatePdfReport } from "../lib/pdfReport";
import { exportJsonFile } from "../lib/fileParser";
import { ChartRenderer } from "../components/ChartRenderer";
import { EmptyDatasetState } from "../components/EmptyDatasetState";

interface ReportsPageProps {
  dataset: DatasetRecord | null;
  insightsReport: InsightsReport | null;
  settings: AppSettings;
  onLogHistory: (title: string, summary: string) => void;
  onNavigate: (page: PageId) => void;
}

export function ReportsPage({
  dataset,
  insightsReport,
  settings,
  onLogHistory,
  onNavigate,
}: ReportsPageProps) {
  const [reportTitle, setReportTitle] = useState("DataMind AI — Executive Data Report");
  const [authorNote, setAuthorNote] = useState("");
  const [exporting, setExporting] = useState(false);
  const [includeSections, setIncludeSections] = useState({
    overview: true,
    quality: true,
    statistics: true,
    charts: true,
    insights: true,
    recommendations: true,
    conclusion: true,
  });

  const chartRef0 = useRef<HTMLDivElement | null>(null);
  const chartRef1 = useRef<HTMLDivElement | null>(null);

  const reportCharts = useMemo(() => {
    if (!dataset) return [];
    return dataset.profile.recommendedCharts.slice(0, 2).map((cfg) => ({
      config: cfg,
      data: buildChartData(dataset.rows, cfg, dataset.profile),
    }));
  }, [dataset]);

  if (!dataset) {
    return <EmptyDatasetState onUploadClick={() => onNavigate("upload")} />;
  }

  const toggleSection = (key: keyof typeof includeSections) => {
    setIncludeSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const chartImages: { title: string; dataUrl: string }[] = [];
      if (includeSections.charts) {
        const refs = [chartRef0, chartRef1];
        for (let i = 0; i < reportCharts.length; i++) {
          const url = await exportChartSvgToPngDataUrl(refs[i].current, {
            title: reportCharts[i].config.title,
            isDark: false,
            scale: 2,
          });
          if (url) {
            chartImages.push({ title: reportCharts[i].config.title, dataUrl: url });
          }
        }
      }

      generatePdfReport({
        dataset,
        insightsReport,
        chartImages,
        reportTitle: reportTitle.trim() || "DataMind AI — Executive Data Report",
        authorNote: authorNote.trim() || undefined,
        includeSections,
      });

      onLogHistory(
        `PDF Report: ${dataset.name}`,
        `Exported formatted PDF report with ${chartImages.length} chart(s)`
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportJson = () => {
    exportJsonFile(
      {
        title: reportTitle,
        generatedAt: new Date().toISOString(),
        dataset: {
          name: dataset.name,
          fileName: dataset.fileName,
          rowCount: dataset.profile.rowCount,
          columnCount: dataset.profile.columnCount,
          qualityScore: dataset.profile.qualityScore,
          completenessPct: dataset.profile.completenessPct,
          duplicateRowCount: dataset.profile.duplicateRowCount,
        },
        numericColumns: dataset.profile.columns.filter((c) => c.type === "numeric"),
        correlations: dataset.profile.correlations.slice(0, 12),
        insightsReport,
      },
      `datamind_summary_${dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`
    );
    onLogHistory(`JSON Summary: ${dataset.name}`, "Downloaded structured analytical summary");
  };

  const numCols = dataset.profile.columns.filter((c) => c.type === "numeric");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Builder Controls */}
      <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-5 space-y-5 lg:sticky lg:top-20">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Report Configuration
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Customize sections included in your downloadable PDF report.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Report Title
            </label>
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Analyst Conclusion Note (Optional)
            </label>
            <textarea
              rows={3}
              value={authorNote}
              onChange={(e) => setAuthorNote(e.target.value)}
              placeholder="Add custom closing commentary…"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 resize-none"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#192642]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Included Sections
          </p>
          {(
            [
              ["overview", "Dataset Overview"],
              ["quality", "Data Quality Summary"],
              ["statistics", "Statistical Analysis"],
              ["charts", "Visualizations"],
              ["insights", "AI Insights"],
              ["recommendations", "Recommendations"],
              ["conclusion", "Conclusion"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 py-1 cursor-pointer"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={includeSections[key]}
                onChange={() => toggleSection(key)}
                className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
              />
            </label>
          ))}
        </div>

        {!insightsReport && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-2">
            <p className="flex items-start gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>Generate AI Insights first to include executive narrative and action items in your PDF.</span>
            </p>
            <button
              type="button"
              onClick={() => onNavigate("insights")}
              className="font-semibold underline cursor-pointer"
            >
              Open AI Insights
            </button>
          </div>
        )}

        <div className="space-y-2 pt-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPdf()}
            className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {exporting ? "Building PDF…" : "Download PDF Report"}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="w-full h-9 rounded-lg border border-slate-200 dark:border-[#243456] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export JSON Summary
          </button>
        </div>
      </aside>

      {/* Live Document Preview (Light paper styling for accurate PDF preview) */}
      <article className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white text-slate-900 overflow-hidden shadow-sm">
        <header className="bg-[#0B1325] text-white px-8 py-7">
          <p className="text-xs text-blue-300 font-medium">DataMind AI Analytical Report</p>
          <h2 className="font-display text-2xl font-bold mt-1">{reportTitle}</h2>
          <p className="text-xs text-slate-300 mt-2">
            Source: {dataset.name} ({dataset.fileName}) · {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
            {dataset.isDemo ? " · Demo data" : ""}
          </p>
        </header>

        <div className="p-8 space-y-8">
          {includeSections.overview && (
            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                1. Dataset Overview
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {insightsReport?.executiveSummary ||
                  `This report summarizes "${dataset.name}" containing ${dataset.profile.rowCount.toLocaleString("en-US")} records across ${dataset.profile.columnCount} columns (${dataset.profile.numericColumns.length} numeric, ${dataset.profile.categoricalColumns.length} categorical, and ${dataset.profile.dateColumns.length} date fields).`}
              </p>
            </section>
          )}

          {includeSections.quality && (
            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                2. Data Quality Summary
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Quality Score</p>
                  <p className="font-display text-xl font-bold text-slate-900 tabular-nums">{dataset.profile.qualityScore}/100</p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Completeness</p>
                  <p className="font-display text-xl font-bold text-slate-900 tabular-nums">{dataset.profile.completenessPct}%</p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Missing Cells</p>
                  <p className="font-display text-xl font-bold text-slate-900 tabular-nums">{dataset.profile.totalMissingCells}</p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Duplicates</p>
                  <p className="font-display text-xl font-bold text-slate-900 tabular-nums">{dataset.profile.duplicateRowCount}</p>
                </div>
              </div>
            </section>
          )}

          {includeSections.statistics && numCols.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                3. Statistical Analysis
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3">Column</th>
                      <th className="py-2 px-2 text-right">Sum</th>
                      <th className="py-2 px-2 text-right">Mean</th>
                      <th className="py-2 px-2 text-right">Median</th>
                      <th className="py-2 px-2 text-right">Min</th>
                      <th className="py-2 pl-2 text-right">Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {numCols.map((c) => (
                      <tr key={c.name}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{c.name}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatFullNumber(c.sum ?? 0)}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatFullNumber(c.mean ?? 0)}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatFullNumber(c.median ?? 0)}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatFullNumber(c.min ?? 0)}</td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums">{formatFullNumber(c.max ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {includeSections.charts && reportCharts.length > 0 && (
            <section className="space-y-6">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                4. Key Visualizations
              </h3>
              {reportCharts.map((rc, idx) => (
                <div key={rc.config.id} className="p-4 rounded-lg border border-slate-200 bg-white">
                  <ChartRenderer
                    config={rc.config}
                    data={rc.data}
                    isDark={false}
                    palette={settings.chartPalette}
                    height={260}
                    showDownload={false}
                    containerRef={idx === 0 ? chartRef0 : chartRef1}
                  />
                </div>
              ))}
            </section>
          )}

          {includeSections.insights && insightsReport && insightsReport.insights.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                5. Key Insights
              </h3>
              <div className="space-y-3">
                {insightsReport.insights.slice(0, 6).map((item) => (
                  <div key={item.id} className="pb-3 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.explanation}</p>
                    <p className="text-xs font-mono text-blue-700 mt-1">Evidence: {item.evidence}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {includeSections.recommendations && insightsReport && insightsReport.insights.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                6. Recommendations
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700">
                {insightsReport.insights.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <span className="font-semibold text-slate-900">{item.title}: </span>
                    {item.recommendedAction}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {includeSections.conclusion && (
            <section className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-900 border-b border-slate-200 pb-2">
                7. Conclusion
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {authorNote.trim() ||
                  insightsReport?.conclusion ||
                  `Analysis of "${dataset.name}" provides verified quantitative evidence to guide operational decisions, prioritize high-performing segments, and maintain high data quality across future reporting cycles.`}
              </p>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}
