import React, { useState } from "react";
import {
  LayoutDashboard,
  Upload,
  Table2,
  MessageSquareText,
  Lightbulb,
  Sparkles,
  BarChart3,
  FileText,
  History,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  Database,
  ChevronDown,
} from "lucide-react";
import type { DatasetRecord, PageId } from "../types/data";

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "Workspace" | "Intelligence" | "System";
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { id: "upload", label: "Dataset Upload", icon: Upload, group: "Workspace" },
  { id: "explorer", label: "Dataset Explorer", icon: Table2, group: "Workspace" },
  { id: "chat", label: "AI Analyst Chat", icon: MessageSquareText, group: "Intelligence" },
  { id: "insights", label: "AI Insights", icon: Lightbulb, group: "Intelligence" },
  { id: "visualizations", label: "Visualizations", icon: BarChart3, group: "Intelligence" },
  { id: "cleaning", label: "Data Cleaning", icon: Sparkles, group: "Intelligence" },
  { id: "reports", label: "Report Generator", icon: FileText, group: "Intelligence" },
  { id: "history", label: "Analysis History", icon: History, group: "System" },
  { id: "settings", label: "Settings", icon: Settings, group: "System" },
];

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: { title: "Dashboard", subtitle: "Workspace overview and recent activity" },
  upload: { title: "Dataset Upload", subtitle: "Import CSV or Excel files with automated validation" },
  explorer: { title: "Dataset Explorer", subtitle: "Inspect records, schema, distributions, and quality" },
  chat: { title: "AI Analyst Chat", subtitle: "Ask natural language questions grounded in your data" },
  insights: { title: "AI Insights", subtitle: "Automated KPIs, correlations, anomalies, and recommendations" },
  cleaning: { title: "Data Cleaning", subtitle: "Review and apply safe, non-destructive transformations" },
  visualizations: { title: "Visualizations", subtitle: "Automated and custom chart studio" },
  reports: { title: "Report Generator", subtitle: "Compile and export executive PDF reports" },
  history: { title: "Analysis History", subtitle: "Past questions, reports, and data actions" },
  settings: { title: "Settings", subtitle: "Theme, privacy controls, and workspace defaults" },
};

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  datasets: DatasetRecord[];
  activeDataset: DatasetRecord | null;
  onSelectDataset: (id: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  children: React.ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  datasets,
  activeDataset,
  onSelectDataset,
  theme,
  onToggleTheme,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const pageMeta = PAGE_TITLES[activePage];
  const groups: ("Workspace" | "Intelligence" | "System")[] = ["Workspace", "Intelligence", "System"];

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] text-[#0F172A] dark:bg-[#070D1A] dark:text-[#E6EDF7] transition-colors duration-200">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[252px] shrink-0 flex flex-col border-r border-slate-200 dark:border-[#192642] bg-white dark:bg-[#0B1325] transition-transform duration-200 ease-out no-print ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-[#192642]">
          <button
            type="button"
            onClick={() => handleNav("dashboard")}
            className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 17V10M10 17V6M16 17V12M20 17V8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="font-display font-bold text-[16px] tracking-tight text-slate-900 dark:text-white">
              DataMind AI
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Nav Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((group) => (
            <div key={group}>
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-600/15 dark:text-blue-300"
                          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/50"
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? "text-blue-600 dark:text-blue-400" : "opacity-80"}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Theme Toggle & Active Context */}
        <div className="p-3 border-t border-slate-200 dark:border-[#192642] space-y-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              {theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
              {theme === "dark" ? "Light Mode" : "Dark Mode"}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {theme === "dark" ? "Dark" : "Light"}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#192642] bg-white/90 dark:bg-[#0B1325]/90 backdrop-blur-md no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-[17px] font-semibold text-slate-900 dark:text-white truncate">
                {pageMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {datasets.length > 0 && (
              <div className="relative hidden sm:flex items-center">
                <Database className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3" />
                <select
                  aria-label="Active dataset"
                  value={activeDataset?.id ?? ""}
                  onChange={(e) => onSelectDataset(e.target.value)}
                  className="appearance-none h-9 pl-8 pr-8 rounded-lg border border-slate-200 dark:border-[#243456] bg-slate-50 dark:bg-[#101C36] text-xs font-medium text-slate-800 dark:text-slate-100 max-w-[230px] truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                >
                  {datasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate(activePage === "upload" ? "chat" : "upload")}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activePage === "upload" ? "Ask Analyst" : "Upload Data"}
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
