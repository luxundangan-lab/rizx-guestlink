"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface PreviewRow {
  rowNumber: number;
  fullName: string;
  rawPhone: string;
  normalizedPhone: string | null;
  location: string;
  notes: string;
  status: "VALID" | "DUPLICATE_EXISTING" | "DUPLICATE_IN_FILE" | "INVALID";
  reason?: string;
}

interface PreviewResponse {
  headers: string[];
  mapping: {
    nameColumn: number;
    phoneColumn: number | null;
    locationColumn: number | null;
    notesColumn: number | null;
  };
  summary: {
    totalRows: number;
    validCount: number;
    duplicateCount: number;
    invalidCount: number;
  };
  rows: PreviewRow[];
}

export function ImportGuestsModal({
  eventId,
  open,
  onClose,
  onImported,
}: {
  eventId: string;
  open: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}) {
  const { toast } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<{
    nameColumn: number;
    phoneColumn: number | null;
    locationColumn: number | null;
    notesColumn: number | null;
  }>({ nameColumn: 0, phoneColumn: null, locationColumn: null, notesColumn: null });
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [resultReport, setResultReport] = useState<{
    importedCount: number;
    skippedDuplicates: number;
    invalidCount: number;
  } | null>(null);

  if (!open) return null;

  function reset() {
    setFile(null);
    setPreview(null);
    setError(null);
    setResultReport(null);
    setIncludeDuplicates(false);
  }

  function handleClose() {
    if (committing) return;
    reset();
    onClose();
  }

  async function runPreview(selectedFile: File, customMapping?: typeof mapping) {
    setError(null);
    setResultReport(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("mode", "preview");
      if (customMapping) {
        formData.append("nameColumn", String(customMapping.nameColumn));
        formData.append("phoneColumn", customMapping.phoneColumn === null ? "none" : String(customMapping.phoneColumn));
        formData.append("locationColumn", customMapping.locationColumn === null ? "none" : String(customMapping.locationColumn));
        formData.append("notesColumn", customMapping.notesColumn === null ? "none" : String(customMapping.notesColumn));
      }

      const res = await fetch(`/api/events/${eventId}/guests/import`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membaca file.");
        setPreview(null);
        return;
      }
      setPreview(data);
      setMapping(data.mapping);
    } catch {
      setError("Terjadi kesalahan saat membaca file.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommit() {
    if (!file) return;
    setCommitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "commit");
      formData.append("includeDuplicates", String(includeDuplicates));
      formData.append("nameColumn", String(mapping.nameColumn));
      formData.append("phoneColumn", mapping.phoneColumn === null ? "none" : String(mapping.phoneColumn));
      formData.append("locationColumn", mapping.locationColumn === null ? "none" : String(mapping.locationColumn));
      formData.append("notesColumn", mapping.notesColumn === null ? "none" : String(mapping.notesColumn));

      const res = await fetch(`/api/events/${eventId}/guests/import`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal mengimpor tamu.");
        return;
      }
      setResultReport({
        importedCount: data.importedCount,
        skippedDuplicates: data.skippedDuplicates,
        invalidCount: data.invalidCount,
      });
      toast(`${data.importedCount} tamu berhasil diimpor.`, "success");
      await onImported();
    } catch {
      setError("Terjadi kesalahan saat mengimpor data.");
    } finally {
      setCommitting(false);
    }
  }

  function updateMap(key: keyof typeof mapping, value: string) {
    const next = {
      ...mapping,
      [key]: value === "none" ? null : Number(value),
    };
    setMapping(next);
    if (file) runPreview(file, next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={handleClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Import Tamu (CSV / XLSX / VCF)</h2>
              <p className="text-xs text-slate-500">Mendukung file Excel/CSV serta file kontak .vcf dari HP / Google Contacts.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {resultReport ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h3 className="mt-2 text-base font-bold text-emerald-900">Import Selesai</h3>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-white p-3">
                  <div className="text-xl font-bold text-emerald-700">{resultReport.importedCount}</div>
                  <div className="text-xs text-slate-500">Berhasil Diimpor</div>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <div className="text-xl font-bold text-amber-600">{resultReport.skippedDuplicates}</div>
                  <div className="text-xs text-slate-500">Duplikat Dilewati</div>
                </div>
                <div className="rounded-xl bg-white p-3">
                  <div className="text-xl font-bold text-red-600">{resultReport.invalidCount}</div>
                  <div className="text-xs text-slate-500">Baris Tidak Valid</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="mt-5 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Kembali ke Daftar Tamu
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
                <div className="flex items-center gap-3">
                  <Upload className="h-5 w-5 text-slate-400" />
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      {file ? file.name : "Pilih file .csv, .xlsx, atau .vcf (maks 5 MB)"}
                    </div>
                    <div className="text-xs text-slate-500">Baris pertama harus berupa nama kolom.</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/events/${eventId}/guests/import-template`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Template CSV
                  </a>
                  <label className="cursor-pointer rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700">
                    Pilih File
                    <input
                      type="file"
                      accept=".csv,.xlsx,.vcf"
                      className="hidden"
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        if (selected) {
                          setFile(selected);
                          runPreview(selected);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {loading && (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menganalisis file...
                </div>
              )}

              {preview && !loading && (
                <>
                  {/* Column mapping */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kolom Nama *</label>
                      <select
                        value={mapping.nameColumn}
                        onChange={(e) => updateMap("nameColumn", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      >
                        {preview.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kolom WhatsApp</label>
                      <select
                        value={mapping.phoneColumn ?? "none"}
                        onChange={(e) => updateMap("phoneColumn", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      >
                        <option value="none">— Tidak ada —</option>
                        {preview.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kolom Kota</label>
                      <select
                        value={mapping.locationColumn ?? "none"}
                        onChange={(e) => updateMap("locationColumn", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      >
                        <option value="none">— Tidak ada —</option>
                        {preview.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kolom Catatan</label>
                      <select
                        value={mapping.notesColumn ?? "none"}
                        onChange={(e) => updateMap("notesColumn", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      >
                        <option value="none">— Tidak ada —</option>
                        {preview.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Summary badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                        Total: {preview.summary.totalRows}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                        Valid: {preview.summary.validCount}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">
                        Duplikat: {preview.summary.duplicateCount}
                      </span>
                      <span className="rounded-full bg-red-50 px-2.5 py-1 font-semibold text-red-700">
                        Invalid: {preview.summary.invalidCount}
                      </span>
                    </div>
                    {preview.summary.duplicateCount > 0 && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          checked={includeDuplicates}
                          onChange={(e) => setIncludeDuplicates(e.target.checked)}
                          className="rounded border-slate-300 text-teal-600"
                        />
                        Tetap impor baris duplikat
                      </label>
                    )}
                  </div>

                  {/* Preview table */}
                  <div className="max-h-64 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Nama</th>
                          <th className="px-3 py-2">WhatsApp</th>
                          <th className="px-3 py-2">Kota</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {preview.rows.map((row) => (
                          <tr key={row.rowNumber} className={row.status === "INVALID" ? "bg-red-50/40" : ""}>
                            <td className="px-3 py-2 text-slate-400">#{row.rowNumber}</td>
                            <td className="px-3 py-2 font-medium text-slate-800">{row.fullName || "-"}</td>
                            <td className="px-3 py-2 text-slate-600">{row.normalizedPhone || row.rawPhone || "-"}</td>
                            <td className="px-3 py-2 text-slate-600">{row.location || "-"}</td>
                            <td className="px-3 py-2">
                              {row.status === "VALID" ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                                </span>
                              ) : row.status === "INVALID" ? (
                                <span className="text-red-700" title={row.reason}>
                                  Invalid: {row.reason}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700" title={row.reason}>
                                  <AlertTriangle className="h-3.5 w-3.5" /> Duplikat
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!resultReport && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!preview || committing || (preview.summary.validCount === 0 && !includeDuplicates)}
              onClick={handleCommit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {committing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Impor Tamu Valid
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
