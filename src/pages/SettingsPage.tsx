import { Sun, Moon, RotateCcw, Trash2, ShieldCheck } from "lucide-react";
import type { AppSettings } from "../types/data";

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onRestoreDemoDatasets: () => void;
  onClearWorkspace: () => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  onRestoreDemoDatasets,
  onClearWorkspace,
}: SettingsPageProps) {
  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: value });
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Appearance */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Appearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose your preferred workspace theme and chart color palette.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-3 border-t border-slate-100 dark:border-[#192642]">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Color Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Deep Navy dark mode and crisp Light mode.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1325] rounded-lg w-fit">
            <button
              type="button"
              onClick={() => update("theme", "dark")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                settings.theme === "dark"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
            <button
              type="button"
              onClick={() => update("theme", "light")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                settings.theme === "light"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-3 border-t border-slate-100 dark:border-[#192642]">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Chart Palette</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Applied across Dashboard, Visualizations Studio, Chat, and PDF exports.
            </p>
          </div>
          <select
            value={settings.chartPalette}
            onChange={(e) => update("chartPalette", e.target.value as AppSettings["chartPalette"])}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <option value="cobalt">Cobalt & Teal</option>
            <option value="ocean">Ocean Blue</option>
            <option value="slate">Executive Slate</option>
          </select>
        </div>
      </section>

      {/* Data Privacy & Analysis Defaults */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Privacy & Analysis Preferences
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Control how numerical summaries and sensitive columns are prepared.
          </p>
        </div>

        <div className="flex items-start justify-between gap-4 pt-3 border-t border-slate-100 dark:border-[#192642]">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Mask PII-like columns before AI analysis
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically hides sample values from columns named like email, phone, address, SSN, or customer name when sending schema summaries to the server.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.maskPiiForAi}
            onChange={(e) => update("maskPiiForAi", e.target.checked)}
            className="w-4 h-4 mt-1 rounded accent-blue-600 cursor-pointer shrink-0"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100 dark:border-[#192642]">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              AI Response Speed
            </label>
            <select
              value={settings.speedMode}
              onChange={(e) => update("speedMode", e.target.value as AppSettings["speedMode"])}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="fast">Fast (Lowest latency)</option>
              <option value="balanced">Balanced (Low reasoning)</option>
              <option value="deep">Deep (Deeper reasoning)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Decimal Precision
            </label>
            <select
              value={settings.decimalPlaces}
              onChange={(e) => update("decimalPlaces", Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100"
            >
              <option value={0}>0 decimals</option>
              <option value={1}>1 decimal</option>
              <option value={2}>2 decimals</option>
              <option value={3}>3 decimals</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Rows per Explorer Page
            </label>
            <select
              value={settings.previewRowLimit}
              onChange={(e) => update("previewRowLimit", Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100"
            >
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
              <option value={100}>100 rows</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Default Export Format
            </label>
            <select
              value={settings.defaultExportFormat}
              onChange={(e) => update("defaultExportFormat", e.target.value as "csv" | "xlsx")}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#0B1325] text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="csv">CSV (.csv)</option>
              <option value="xlsx">Excel (.xlsx)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Local Data Management */}
      <section className="rounded-xl border border-slate-200 dark:border-[#1E2E4D] bg-white dark:bg-[#0E172A] p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Workspace Data
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Uploaded datasets are stored locally in your browser via IndexedDB. AI requests are routed securely through the server backend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-[#192642]">
          <button
            type="button"
            onClick={onRestoreDemoDatasets}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#243456] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Demo Datasets
          </button>
          <button
            type="button"
            onClick={onClearWorkspace}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-200 dark:border-rose-500/35 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All Local Data
          </button>
        </div>
      </section>
    </div>
  );
}
