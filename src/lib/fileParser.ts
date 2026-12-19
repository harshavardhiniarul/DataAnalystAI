import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { DataRow } from "../types/data";

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const ALLOWED_EXTENSIONS = ["csv", "xls", "xlsx"] as const;

export interface ParsedFileResult {
  headers: string[];
  rows: DataRow[];
  fileType: "csv" | "xls" | "xlsx";
  fileName: string;
  fileSizeBytes: number;
  sheetName?: string;
}

export function validateUploadFile(file: File): { valid: boolean; error?: string; ext?: "csv" | "xls" | "xlsx" } {
  const parts = file.name.split(".");
  const ext = (parts.length > 1 ? parts[parts.length - 1] : "").toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
    return {
      valid: false,
      error: `Unsupported file type ".${ext || "unknown"}". Please upload a CSV, XLS, or XLSX file.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: "The selected file is empty (0 bytes). Please choose a file containing data.",
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size (${mb} MB) exceeds the 25 MB limit. Please upload a smaller file or sample subset.`,
    };
  }

  return { valid: true, ext: ext as "csv" | "xls" | "xlsx" };
}

function normalizeHeadersAndRows(rawHeaders: string[], rawRows: Record<string, unknown>[]): { headers: string[]; rows: DataRow[] } {
  const seen = new Map<string, number>();
  const headerMap = new Map<string, string>();
  const headers: string[] = [];

  for (let i = 0; i < rawHeaders.length; i++) {
    const base = String(rawHeaders[i] ?? "").trim() || `Column_${i + 1}`;
    const count = seen.get(base) ?? 0;
    const uniqueName = count === 0 ? base : `${base}_${count + 1}`;
    seen.set(base, count + 1);
    headerMap.set(rawHeaders[i], uniqueName);
    headers.push(uniqueName);
  }

  const rows: DataRow[] = [];
  for (const raw of rawRows) {
    const cleanRow: DataRow = {};
    let hasAnyValue = false;
    for (const orig of rawHeaders) {
      const target = headerMap.get(orig) ?? orig;
      const val = raw[orig];
      if (val === undefined || val === null || val === "") {
        cleanRow[target] = null;
      } else if (typeof val === "number" || typeof val === "boolean") {
        cleanRow[target] = val;
        hasAnyValue = true;
      } else if (val instanceof Date && !Number.isNaN(val.getTime())) {
        cleanRow[target] = val.toISOString().slice(0, 10);
        hasAnyValue = true;
      } else {
        const str = String(val);
        cleanRow[target] = str === "" ? null : str;
        if (str.trim() !== "") hasAnyValue = true;
      }
    }
    if (hasAnyValue) rows.push(cleanRow);
  }

  return { headers, rows };
}

export async function parseDataFile(file: File): Promise<ParsedFileResult> {
  const validation = validateUploadFile(file);
  if (!validation.valid || !validation.ext) {
    throw new Error(validation.error || "Invalid file.");
  }

  const ext = validation.ext;

  if (ext === "csv") {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: "greedy",
        dynamicTyping: false,
        complete: (results) => {
          const fields = results.meta.fields ?? [];
          if (fields.length === 0) {
            reject(new Error("Could not detect any column headers in this CSV file."));
            return;
          }
          const { headers, rows } = normalizeHeadersAndRows(fields, results.data);
          if (rows.length === 0) {
            reject(new Error("The CSV file contains headers but no data rows."));
            return;
          }
          resolve({
            headers,
            rows,
            fileType: "csv",
            fileName: file.name,
            fileSizeBytes: file.size,
          });
        },
        error: (err) => {
          reject(new Error(`CSV parsing failed: ${err.message}`));
        },
      });
    });
  }

  // Excel (.xls, .xlsx) via SheetJS
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("The Excel workbook does not contain any readable sheets.");
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: null,
    raw: false,
  });

  if (jsonRows.length === 0) {
    throw new Error(`Sheet "${firstSheetName}" is empty or has no readable rows.`);
  }

  const headerSet = new Set<string>();
  for (const r of jsonRows) {
    Object.keys(r).forEach((k) => headerSet.add(k));
  }
  const rawHeaders = Array.from(headerSet);
  const { headers, rows } = normalizeHeadersAndRows(rawHeaders, jsonRows);

  return {
    headers,
    rows,
    fileType: ext,
    fileName: file.name,
    fileSizeBytes: file.size,
    sheetName: firstSheetName,
  };
}

export function exportRowsToCsv(rows: DataRow[], headers: string[], fileName: string): void {
  const csv = Papa.unparse({
    fields: headers,
    data: rows.map((r) => headers.map((h) => r[h] ?? "")),
  });
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, fileName.endsWith(".csv") ? fileName : `${fileName}.csv`);
}

export function exportRowsToExcel(rows: DataRow[], headers: string[], fileName: string): void {
  const ordered = rows.map((r) => {
    const obj: Record<string, string | number | boolean | null> = {};
    for (const h of headers) {
      const val = r[h];
      obj[h] = val === undefined ? null : val;
    }
    return obj;
  });
  const worksheet = XLSX.utils.json_to_sheet(ordered, { header: headers });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "CleanedData");
  const outName = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(workbook, outName);
}

export function exportJsonFile(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8;" });
  triggerDownload(blob, fileName.endsWith(".json") ? fileName : `${fileName}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
