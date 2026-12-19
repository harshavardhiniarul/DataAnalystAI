export type ColumnType = "numeric" | "categorical" | "date" | "boolean" | "id" | "text";

export type ChartType = "bar" | "line" | "pie" | "donut" | "area" | "scatter" | "histogram";

export type AggregationType = "sum" | "avg" | "count" | "min" | "max" | "median";

export type PageId =
  | "dashboard"
  | "upload"
  | "explorer"
  | "chat"
  | "insights"
  | "cleaning"
  | "visualizations"
  | "reports"
  | "history"
  | "settings";

export type DataRow = Record<string, string | number | boolean | null | undefined>;

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  isPiiLike: boolean;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  // Numeric stats
  mean?: number;
  median?: number;
  stdDev?: number;
  min?: number;
  max?: number;
  sum?: number;
  q1?: number;
  q3?: number;
  iqr?: number;
  outlierCount?: number;
  // Categorical stats
  topValues?: { value: string; count: number; pct: number }[];
  // Date stats
  minDate?: string;
  maxDate?: string;
  // Format issues
  hasWhitespaceIssues?: boolean;
  hasCasingIssues?: boolean;
  numericStringCount?: number;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  strength: "strong" | "moderate" | "weak" | "none";
  direction: "positive" | "negative" | "neutral";
  n: number;
}

export interface QualityIssue {
  id: string;
  type: "missing" | "duplicate" | "whitespace" | "casing" | "numeric_format" | "date_format" | "outlier";
  severity: "high" | "medium" | "low";
  column: string | null;
  affectedRows: number;
  description: string;
  suggestedAction: string;
  actionType:
    | "remove_duplicates"
    | "fill_median"
    | "fill_mean"
    | "fill_mode"
    | "fill_unknown"
    | "drop_missing"
    | "trim_whitespace"
    | "title_case"
    | "parse_numeric"
    | "standardize_date"
    | "cap_outliers";
  aiRationale?: string;
  aiRiskNote?: string;
  aiPriority?: "high" | "medium" | "low";
  status: "pending" | "accepted" | "rejected";
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  totalMissingCells: number;
  missingCellPct: number;
  completenessPct: number;
  qualityScore: number;
  numericColumns: string[];
  categoricalColumns: string[];
  dateColumns: string[];
  booleanColumns: string[];
  piiColumns: string[];
  columns: ColumnProfile[];
  correlations: CorrelationPair[];
  issues: QualityIssue[];
  recommendedCharts: ChartConfig[];
}

export interface DatasetRecord {
  id: string;
  name: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: "csv" | "xls" | "xlsx" | "demo";
  isDemo: boolean;
  uploadedAt: string;
  rows: DataRow[];
  headers: string[];
  profile: DatasetProfile;
  parentDatasetId?: string;
  cleanedFromName?: string;
}

export interface ChartConfig {
  id: string;
  type: ChartType;
  title: string;
  xColumn: string;
  yColumn: string;
  aggregation: AggregationType;
  limit?: number;
  reason?: string;
}

export interface AnalysisOperation {
  type:
    | "summary"
    | "group_aggregate"
    | "top_n"
    | "correlation"
    | "trend_over_time"
    | "compare_categories"
    | "outlier_detection"
    | "distribution"
    | "data_quality"
    | "filter_count"
    | "explain_dataset";
  label: string;
  groupBy?: string;
  metric?: string;
  secondaryMetric?: string;
  aggregation?: AggregationType;
  limit?: number;
  sortDir?: "desc" | "asc";
  filterColumn?: string;
  filterOperator?: "equals" | "contains" | "gt" | "gte" | "lt" | "lte" | "neq";
  filterValue?: string;
}

export interface AnalysisPlan {
  canAnswer: boolean;
  cannotAnswerReason: string;
  intentSummary: string;
  operations: AnalysisOperation[];
  hasChart: boolean;
  recommendedChart?: {
    type: ChartType;
    title: string;
    xColumn: string;
    yColumn: string;
    aggregation: AggregationType;
  };
}

export interface ComputedTable {
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface ComputedResult {
  operation: AnalysisOperation;
  summary: string;
  metrics: { label: string; value: string }[];
  table?: ComputedTable;
  chartData?: Record<string, string | number>[];
}

export interface AgentStep {
  label: string;
  status: "done" | "active" | "skipped" | "error";
  detail?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isStreaming?: boolean;
  error?: string;
  cannotAnswer?: boolean;
  agentSteps?: AgentStep[];
  computedResults?: ComputedResult[];
  chartConfig?: ChartConfig;
  chartData?: Record<string, string | number>[];
}

export interface InsightItem {
  id: string;
  title: string;
  category: "kpi" | "performance" | "trend" | "correlation" | "anomaly" | "quality" | "recommendation";
  severity: "info" | "positive" | "warning" | "critical";
  explanation: string;
  evidence: string;
  businessImpact: string;
  recommendedAction: string;
}

export interface InsightsReport {
  datasetId: string;
  generatedAt: string;
  executiveSummary: string;
  conclusion: string;
  insights: InsightItem[];
}

export interface HistoryEntry {
  id: string;
  type: "chat" | "insights" | "cleaning" | "report" | "upload";
  datasetId: string;
  datasetName: string;
  title: string;
  summary: string;
  timestamp: string;
}

export type AiSpeedMode = "fast" | "balanced" | "deep";

export interface AppSettings {
  theme: "dark" | "light";
  maskPiiForAi: boolean;
  decimalPlaces: number;
  previewRowLimit: number;
  defaultExportFormat: "csv" | "xlsx";
  chartPalette: "cobalt" | "ocean" | "slate";
  speedMode: AiSpeedMode;
}

export interface CleaningPreview {
  issueId: string;
  affectedCount: number;
  samples: {
    rowIndex: number;
    column: string;
    before: string;
    after: string;
  }[];
  summary: string;
}
