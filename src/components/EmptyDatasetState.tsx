import { Upload, Database } from "lucide-react";

interface EmptyDatasetStateProps {
  title?: string;
  description?: string;
  onUploadClick: () => void;
  onLoadDemoClick?: () => void;
}

export function EmptyDatasetState({
  title = "No dataset selected yet",
  description = "Upload a CSV or Excel spreadsheet to run verified calculations, or load one of the built-in demo datasets to explore every feature.",
  onUploadClick,
  onLoadDemoClick,
}: EmptyDatasetStateProps) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] px-6 py-14 text-center max-w-xl mx-auto my-8">
      <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
        <Database className="w-6 h-6" />
      </div>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-2">
        {title}
      </h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
        {description}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onUploadClick}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          Upload Dataset
        </button>
        {onLoadDemoClick && (
          <button
            type="button"
            onClick={onLoadDemoClick}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load Demo Data
          </button>
        )}
      </div>
    </div>
  );
}
