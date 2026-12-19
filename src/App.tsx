import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AppSettings,
  ChatMessage,
  DatasetRecord,
  HistoryEntry,
  InsightsReport,
  PageId,
} from "./types/data";
import { getDemoDatasets } from "./data/demoDatasets";
import {
  clearAllLocalWorkspaceData,
  clearDatasetsDb,
  deleteDatasetFromDb,
  loadActiveDatasetId,
  loadChatsCache,
  loadDatasetsFromDb,
  loadHistory,
  loadInsightsCache,
  loadSettings,
  saveActiveDatasetId,
  saveChatsCache,
  saveDatasetToDb,
  saveHistory,
  saveInsightsCache,
  saveSettings,
} from "./lib/storage";
import { Layout } from "./components/Layout";
import { DashboardPage } from "./pages/DashboardPage";
import { UploadPage } from "./pages/UploadPage";
import { ExplorerPage } from "./pages/ExplorerPage";
import { ChatPage } from "./pages/ChatPage";
import { InsightsPage } from "./pages/InsightsPage";
import { CleaningPage } from "./pages/CleaningPage";
import { VisualizationsPage } from "./pages/VisualizationsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { HistoryPage } from "./pages/HistoryPage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  const demoTemplates = useMemo(() => getDemoDatasets(), []);

  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [insightsCache, setInsightsCache] = useState<Record<string, InsightsReport>>(() => loadInsightsCache());
  const [chatsCache, setChatsCache] = useState<Record<string, ChatMessage[]>>(() => loadChatsCache());

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveSettings(settings);
  }, [settings]);

  // Hydrate datasets from IndexedDB (preload demo datasets only when workspace is empty)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const stored = await loadDatasetsFromDb();
      if (!mounted) return;
      if (stored.length > 0) {
        setDatasets(stored);
        const savedId = loadActiveDatasetId();
        const valid = stored.find((d) => d.id === savedId);
        setActiveDatasetId(valid ? valid.id : stored[0].id);
      } else {
        setDatasets(demoTemplates);
        setActiveDatasetId(demoTemplates[0]?.id ?? null);
      }
      setHydrated(true);
    })();
    return () => {
      mounted = false;
    };
  }, [demoTemplates]);

  useEffect(() => {
    if (hydrated) saveActiveDatasetId(activeDatasetId);
  }, [activeDatasetId, hydrated]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveInsightsCache(insightsCache);
  }, [insightsCache]);

  useEffect(() => {
    saveChatsCache(chatsCache);
  }, [chatsCache]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0] ?? null,
    [datasets, activeDatasetId]
  );

  const appendHistory = useCallback(
    (type: HistoryEntry["type"], dataset: DatasetRecord, title: string, summary: string) => {
      const entry: HistoryEntry = {
        id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type,
        datasetId: dataset.id,
        datasetName: dataset.name,
        title,
        summary,
        timestamp: new Date().toISOString(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 100));
    },
    []
  );

  const handleDatasetAdded = useCallback(
    (ds: DatasetRecord) => {
      setDatasets((prev) => {
        const filtered = prev.filter((item) => item.id !== ds.id);
        return [ds, ...filtered];
      });
      setActiveDatasetId(ds.id);
      void saveDatasetToDb(ds);
      appendHistory(
        "upload",
        ds,
        `Loaded dataset: ${ds.name}`,
        `${ds.profile.rowCount} rows · ${ds.profile.columnCount} columns · ${ds.profile.completenessPct}% complete`
      );
    },
    [appendHistory]
  );

  const handleDeleteDataset = useCallback(
    (id: string) => {
      setDatasets((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (activeDatasetId === id) {
          setActiveDatasetId(next[0]?.id ?? null);
        }
        return next;
      });
      void deleteDatasetFromDb(id);
    },
    [activeDatasetId]
  );

  const handleUpdateMessages = useCallback((datasetId: string, messages: ChatMessage[]) => {
    setChatsCache((prev) => ({ ...prev, [datasetId]: messages }));
  }, []);

  const handleSaveInsightsReport = useCallback((datasetId: string, report: InsightsReport) => {
    setInsightsCache((prev) => ({ ...prev, [datasetId]: report }));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }, []);

  const handleRestoreDemoDatasets = useCallback(() => {
    setDatasets((prev) => {
      const userOnly = prev.filter((d) => !d.isDemo);
      const merged = [...userOnly, ...demoTemplates];
      return merged;
    });
    demoTemplates.forEach((d) => void saveDatasetToDb(d));
    if (!activeDatasetId) setActiveDatasetId(demoTemplates[0]?.id ?? null);
  }, [demoTemplates, activeDatasetId]);

  const handleClearWorkspace = useCallback(() => {
    void clearDatasetsDb();
    clearAllLocalWorkspaceData();
    setDatasets([]);
    setActiveDatasetId(null);
    setHistory([]);
    setInsightsCache({});
    setChatsCache({});
  }, []);

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      datasets={datasets}
      activeDataset={activeDataset}
      onSelectDataset={setActiveDatasetId}
      theme={settings.theme}
      onToggleTheme={handleToggleTheme}
    >
      {activePage === "dashboard" && (
        <DashboardPage
          datasets={datasets}
          activeDataset={activeDataset}
          insightsCache={insightsCache}
          history={history}
          settings={settings}
          onNavigate={setActivePage}
          onSelectDataset={setActiveDatasetId}
          onDeleteDataset={handleDeleteDataset}
        />
      )}

      {activePage === "upload" && (
        <UploadPage
          datasets={datasets}
          activeDataset={activeDataset}
          demoTemplates={demoTemplates}
          onDatasetAdded={handleDatasetAdded}
          onSelectDataset={setActiveDatasetId}
          onDeleteDataset={handleDeleteDataset}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "explorer" && (
        <ExplorerPage
          dataset={activeDataset}
          settings={settings}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "chat" && (
        <ChatPage
          dataset={activeDataset}
          messages={activeDataset ? chatsCache[activeDataset.id] ?? [] : []}
          settings={settings}
          onChangeSpeedMode={(mode) => setSettings((prev) => ({ ...prev, speedMode: mode }))}
          onUpdateMessages={handleUpdateMessages}
          onLogHistory={(title, summary) => {
            if (activeDataset) appendHistory("chat", activeDataset, title, summary);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "insights" && (
        <InsightsPage
          dataset={activeDataset}
          report={activeDataset ? insightsCache[activeDataset.id] ?? null : null}
          settings={settings}
          onSaveReport={handleSaveInsightsReport}
          onLogHistory={(title, summary) => {
            if (activeDataset) appendHistory("insights", activeDataset, title, summary);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "cleaning" && (
        <CleaningPage
          dataset={activeDataset}
          speedMode={settings.speedMode}
          onSaveCleanedDataset={handleDatasetAdded}
          onLogHistory={(title, summary) => {
            if (activeDataset) appendHistory("cleaning", activeDataset, title, summary);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "visualizations" && (
        <VisualizationsPage
          dataset={activeDataset}
          settings={settings}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "reports" && (
        <ReportsPage
          dataset={activeDataset}
          insightsReport={activeDataset ? insightsCache[activeDataset.id] ?? null : null}
          settings={settings}
          onLogHistory={(title, summary) => {
            if (activeDataset) appendHistory("report", activeDataset, title, summary);
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "history" && (
        <HistoryPage
          history={history}
          datasets={datasets}
          onDeleteEntry={(id) => setHistory((prev) => prev.filter((e) => e.id !== id))}
          onClearHistory={() => setHistory([])}
          onSelectDataset={setActiveDatasetId}
          onNavigate={setActivePage}
        />
      )}

      {activePage === "settings" && (
        <SettingsPage
          settings={settings}
          onUpdateSettings={setSettings}
          onRestoreDemoDatasets={handleRestoreDemoDatasets}
          onClearWorkspace={handleClearWorkspace}
        />
      )}
    </Layout>
  );
}
