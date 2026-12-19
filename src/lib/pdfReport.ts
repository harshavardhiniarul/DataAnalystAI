import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { DatasetRecord, InsightsReport } from "../types/data";
import { formatFullNumber } from "./dataEngine";

export interface PdfReportOptions {
  dataset: DatasetRecord;
  insightsReport?: InsightsReport | null;
  chartImages?: { title: string; dataUrl: string }[];
  reportTitle?: string;
  authorNote?: string;
  includeSections: {
    overview: boolean;
    quality: boolean;
    statistics: boolean;
    charts: boolean;
    insights: boolean;
    recommendations: boolean;
    conclusion: boolean;
  };
}

export function generatePdfReport(opts: PdfReportOptions): void {
  const { dataset, insightsReport, chartImages = [], includeSections } = opts;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Header Banner
  doc.setFillColor(11, 19, 37);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(opts.reportTitle || "DataMind AI — Analytical Report", margin, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(180, 198, 224);
  doc.text(`${dataset.name}${dataset.isDemo ? "  [DEMO DATA]" : ""}`, margin, 22);
  doc.text(`Generated ${new Date().toLocaleString("en-US")}`, margin, 28);

  y = 44;

  // Section: Overview
  if (includeSections.overview) {
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("1. Dataset Overview", margin, y);
    y += 7;

    if (insightsReport?.executiveSummary) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(insightsReport.executiveSummary, pageWidth - margin * 2);
      doc.text(lines, margin, y);
      y += lines.length * 4.5 + 4;
    }

    autoTable(doc, {
      startY: y,
      head: [["Metric", "Value"]],
      body: [
        ["Dataset Name", dataset.name],
        ["Source File", dataset.fileName],
        ["Total Rows", dataset.profile.rowCount.toLocaleString("en-US")],
        ["Total Columns", String(dataset.profile.columnCount)],
        ["Numeric Columns", dataset.profile.numericColumns.join(", ") || "None"],
        ["Categorical Columns", dataset.profile.categoricalColumns.join(", ") || "None"],
        ["Date Columns", dataset.profile.dateColumns.join(", ") || "None"],
      ],
      styles: { fontSize: 9, cellPadding: 2.8 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      margin: { left: margin, right: margin },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  }

  // Section: Data Quality
  if (includeSections.quality) {
    ensureSpace(45);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("2. Data Quality Summary", margin, y);
    y += 6;

    autoTable(doc, {
      startY: y,
      head: [["Quality Metric", "Result"]],
      body: [
        ["Quality Score", `${dataset.profile.qualityScore} / 100`],
        ["Cell Completeness", `${dataset.profile.completenessPct}%`],
        ["Missing Cells", `${dataset.profile.totalMissingCells} (${dataset.profile.missingCellPct}%)`],
        ["Exact Duplicate Rows", String(dataset.profile.duplicateRowCount)],
        ["Flagged Issues", String(dataset.profile.issues.length)],
      ],
      styles: { fontSize: 9, cellPadding: 2.6 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255 },
      margin: { left: margin, right: margin },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;

    if (dataset.profile.issues.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [["Issue Type", "Column", "Severity", "Affected Rows", "Description"]],
        body: dataset.profile.issues.slice(0, 12).map((i) => [
          i.type,
          i.column ?? "All Columns",
          i.severity,
          String(i.affectedRows),
          i.description,
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [71, 85, 105], textColor: 255 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
    }
  }

  // Section: Statistical Summary
  if (includeSections.statistics) {
    ensureSpace(45);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("3. Statistical Summary", margin, y);
    y += 6;

    const numCols = dataset.profile.columns.filter((c) => c.type === "numeric");
    if (numCols.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [["Column", "Sum", "Mean", "Median", "Std Dev", "Min", "Max", "Outliers"]],
        body: numCols.map((c) => [
          c.name,
          formatFullNumber(c.sum ?? 0),
          formatFullNumber(c.mean ?? 0),
          formatFullNumber(c.median ?? 0),
          formatFullNumber(c.stdDev ?? 0),
          formatFullNumber(c.min ?? 0),
          formatFullNumber(c.max ?? 0),
          String(c.outlierCount ?? 0),
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [37, 99, 235], textColor: 255 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text("No numeric columns detected in this dataset.", margin, y);
      y += 8;
    }

    if (dataset.profile.correlations.length > 0) {
      ensureSpace(35);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text("Top Pearson Correlations (Note: correlation does not imply causation)", margin, y);
      y += 4;
      autoTable(doc, {
        startY: y,
        head: [["Column A", "Column B", "Pearson r", "Strength", "n"]],
        body: dataset.profile.correlations.slice(0, 8).map((c) => [
          c.colA,
          c.colB,
          String(c.r),
          c.strength,
          String(c.n),
        ]),
        styles: { fontSize: 8, cellPadding: 2.2 },
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        margin: { left: margin, right: margin },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
    }
  }

  // Section: Charts
  if (includeSections.charts && chartImages.length > 0) {
    ensureSpace(80);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("4. Key Visualizations", margin, y);
    y += 7;

    for (const img of chartImages) {
      ensureSpace(82);
      try {
        const imgW = pageWidth - margin * 2;
        const imgH = 74;
        doc.addImage(img.dataUrl, "PNG", margin, y, imgW, imgH);
        y += imgH + 8;
      } catch {
        // Skip invalid image safely
      }
    }
  }

  // Section: Insights
  if (includeSections.insights && insightsReport?.insights?.length) {
    ensureSpace(40);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("5. Automated AI Insights", margin, y);
    y += 6;

    const insightItems = insightsReport.insights.filter((i) => i.category !== "recommendation");
    autoTable(doc, {
      startY: y,
      head: [["Insight", "Category", "Explanation", "Numerical Evidence"]],
      body: insightItems.map((i) => [i.title, i.category, i.explanation, i.evidence]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 22 }, 3: { cellWidth: 42 } },
      margin: { left: margin, right: margin },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  }

  // Section: Recommendations
  if (includeSections.recommendations && insightsReport?.insights?.length) {
    ensureSpace(35);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("6. Actionable Recommendations", margin, y);
    y += 6;

    autoTable(doc, {
      startY: y,
      head: [["Focus Area", "Business Impact", "Recommended Action"]],
      body: insightsReport.insights.slice(0, 8).map((i) => [
        i.title,
        i.businessImpact,
        i.recommendedAction,
      ]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255 },
      columnStyles: { 0: { cellWidth: 40 } },
      margin: { left: margin, right: margin },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  }

  // Section: Conclusion
  if (includeSections.conclusion) {
    ensureSpace(28);
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("7. Conclusion", margin, y);
    y += 6;

    const text =
      insightsReport?.conclusion ||
      opts.authorNote ||
      `Analysis of "${dataset.name}" (${dataset.profile.rowCount} records, ${dataset.profile.completenessPct}% completeness) highlights key opportunities for performance optimization and ongoing data quality monitoring.`;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, pageWidth - margin * 2);
    doc.text(lines, margin, y);
  }

  // Footers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`DataMind AI  ·  Your Data. Your Questions. Intelligent Answers.`, margin, pageHeight - 8);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin - 20, pageHeight - 8);
  }

  const safeName = dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`datamind_report_${safeName || "analysis"}.pdf`);
}
