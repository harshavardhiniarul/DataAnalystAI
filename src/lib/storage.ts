import type { AppSettings, ChatMessage, DatasetRecord, HistoryEntry, InsightsReport } from "../types/data";

const DB_NAME = "datamind_ai_db";
const DB_VERSION = 1;
const STORE_DATASETS = "datasets";

const KEY_HISTORY = "datamind_history_v1";
const KEY_INSIGHTS = "datamind_insights_v1";
const KEY_CHATS = "datamind_chats_v1";
const KEY_SETTINGS = "datamind_settings_v1";
const KEY_ACTIVE_DATASET = "datamind_active_dataset_v1";

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  maskPiiForAi: true,
  decimalPlaces: 2,
  previewRowLimit: 50,
  defaultExportFormat: "csv",
  chartPalette: "cobalt",
  speedMode: "fast",
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DATASETS)) {
        db.createObjectStore(STORE_DATASETS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadDatasetsFromDb(): Promise<DatasetRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, "readonly");
      const store = tx.objectStore(STORE_DATASETS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as DatasetRecord[]) ?? [];
        list.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveDatasetToDb(dataset: DatasetRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, "readwrite");
      tx.objectStore(STORE_DATASETS).put(dataset);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful silent fallback if IndexedDB restricted
  }
}

export async function deleteDatasetFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, "readwrite");
      tx.objectStore(STORE_DATASETS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearDatasetsDb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DATASETS, "readwrite");
      tx.objectStore(STORE_DATASETS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(KEY_HISTORY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore quota errors
  }
}

export function loadInsightsCache(): Record<string, InsightsReport> {
  try {
    const raw = localStorage.getItem(KEY_INSIGHTS);
    return raw ? (JSON.parse(raw) as Record<string, InsightsReport>) : {};
  } catch {
    return {};
  }
}

export function saveInsightsCache(cache: Record<string, InsightsReport>): void {
  try {
    localStorage.setItem(KEY_INSIGHTS, JSON.stringify(cache));
  } catch {
    // Ignore
  }
}

export function loadChatsCache(): Record<string, ChatMessage[]> {
  try {
    const raw = localStorage.getItem(KEY_CHATS);
    return raw ? (JSON.parse(raw) as Record<string, ChatMessage[]>) : {};
  } catch {
    return {};
  }
}

export function saveChatsCache(cache: Record<string, ChatMessage[]>): void {
  try {
    // Trim computed table size per dataset before persisting
    const compact: Record<string, ChatMessage[]> = {};
    for (const [k, msgs] of Object.entries(cache)) {
      compact[k] = msgs.slice(-25).map((m) => ({ ...m, isStreaming: false }));
    }
    localStorage.setItem(KEY_CHATS, JSON.stringify(compact));
  } catch {
    // Ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadActiveDatasetId(): string | null {
  try {
    return localStorage.getItem(KEY_ACTIVE_DATASET);
  } catch {
    return null;
  }
}

export function saveActiveDatasetId(id: string | null): void {
  try {
    if (id) localStorage.setItem(KEY_ACTIVE_DATASET, id);
    else localStorage.removeItem(KEY_ACTIVE_DATASET);
  } catch {
    // Ignore
  }
}

export function clearAllLocalWorkspaceData(): void {
  try {
    localStorage.removeItem(KEY_HISTORY);
    localStorage.removeItem(KEY_INSIGHTS);
    localStorage.removeItem(KEY_CHATS);
    localStorage.removeItem(KEY_ACTIVE_DATASET);
  } catch {
    // Ignore
  }
}
