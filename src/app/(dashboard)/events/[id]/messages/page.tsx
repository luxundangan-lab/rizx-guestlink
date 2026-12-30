"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { AlertTriangle, Check, Copy, Loader2, MessageCircle, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { analyzeTemplate, buildWhatsAppUrl, renderInvitationMessage } from "@/lib/template";

interface TemplateRecord {
  id: string;
  name: string;
  body: string;
  isDefault: boolean;
  isActive: boolean;
}

interface PreviewGuest {
  id: string;
  fullName: string;
  location: string | null;
  whatsappNumber: string | null;
  invitationLink: string;
}

export default function EventMessagesPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { dict, toast } = useApp();

  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [guests, setGuests] = useState<PreviewGuest[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [previewGuestId, setPreviewGuestId] = useState<string>("sample");

  const [draftName, setDraftName] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [newTplName, setNewTplName] = useState("");
  const [showNewTpl, setShowNewTpl] = useState(false);

  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadDone = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, guestRes] = await Promise.all([
        fetch(`/api/events/${eventId}/templates`, { cache: "no-store" }),
        fetch(`/api/events/${eventId}/guests?pageSize=25`, { cache: "no-store" }),
      ]);
      if (tplRes.ok) {
        const tData = await tplRes.json();
        const list: TemplateRecord[] = tData.templates ?? [];
        setTemplates(list);
        const active = list.find((t) => t.isActive) ?? list[0];
        if (active) {
          setSelectedTemplateId(active.id);
          setDraftName(active.name);
          setDraftBody(active.body);
        }
      }
      if (guestRes.ok) {
        const gData = await guestRes.json();
        const gList: PreviewGuest[] = gData.guests ?? [];
        setGuests(gList);
        if (gList[0]) setPreviewGuestId(gList[0].id);
      }
    } finally {
      setLoading(false);
      setTimeout(() => {
        initialLoadDone.current = true;
      }, 100);
    }
  }, [eventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const analysis = analyzeTemplate(draftBody);

  const saveTemplate = useCallback(
    async (id: string, name: string, body: string, makeActive = true) => {
      const check = analyzeTemplate(body);
      if (check.unknownPlaceholders.length > 0) {
        setSaveState("error");
        setSaveError(
          `Placeholder tidak dikenal: ${check.unknownPlaceholders.map((p) => `{${p}}`).join(", ")}. Gunakan hanya {link}, {nama}, {kota}.`,
        );
        return;
      }
      if (!name.trim() || !body.trim()) return;

      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/events/${eventId}/templates/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), body, isActive: makeActive }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSaveState("error");
          setSaveError(data.error || "Gagal menyimpan.");
          return;
        }
        setTemplates((prev) =>
          prev.map((t) => ({
            ...t,
            ...(t.id === id ? data.template : {}),
            isActive: makeActive ? t.id === id : t.isActive,
          })),
        );
        setSaveState("saved");
      } catch {
        setSaveState("error");
        setSaveError("Gagal terhubung ke server.");
      }
    },
    [eventId],
  );

  // Debounced autosave
  useEffect(() => {
    if (!initialLoadDone.current || !selectedTemplateId) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    setSaveState("saving");
    autosaveTimerRef.current = setTimeout(() => {
      saveTemplate(selectedTemplateId, draftName, draftBody, false);
    }, 900);
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [draftName, draftBody, selectedTemplateId, saveTemplate]);

  function selectTemplate(tpl: TemplateRecord) {
    initialLoadDone.current = false;
    setSelectedTemplateId(tpl.id);
    setDraftName(tpl.name);
    setDraftBody(tpl.body);
    setSaveError(null);
    setSaveState("saved");
    setTimeout(() => {
      initialLoadDone.current = true;
    }, 100);
  }

  async function handleSetActive() {
    if (!selectedTemplateId) return;
    await saveTemplate(selectedTemplateId, draftName, draftBody, true);
    toast(`Template "${draftName}" dijadikan aktif untuk share WhatsApp.`, "success");
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTplName.trim()) return;
    const res = await fetch(`/api/events/${eventId}/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newTplName.trim(),
        body: draftBody,
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal membuat template.", "error");
      return;
    }
    setTemplates((prev) => [...prev.map((t) => ({ ...t, isActive: false })), data.template]);
    setNewTplName("");
    setShowNewTpl(false);
    selectTemplate(data.template);
    toast("Template baru berhasil dibuat.", "success");
  }

  async function handleDeleteTemplate(id: string) {
    if (!window.confirm("Hapus template ini?")) return;
    const res = await fetch(`/api/events/${eventId}/templates/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal menghapus template.", "error");
      return;
    }
    await loadData();
    toast("Template dihapus.", "success");
  }

  const activePreviewGuest = guests.find((g) => g.id === previewGuestId) ?? {
    id: "sample",
    fullName: "Bapak Ahmad & Keluarga",
    location: "Jakarta Selatan",
    whatsappNumber: null,
    invitationLink: "https://rizx-guestlink.app/i/contoh-token",
  };

  const renderedPreview = renderInvitationMessage(draftBody, {
    nama: activePreviewGuest.fullName,
    kota: activePreviewGuest.location,
    link: activePreviewGuest.invitationLink,
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {dict.common.loading}
      </div>
    );
  }

  const currentTpl = templates.find((t) => t.id === selectedTemplateId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.messages}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Susun pesan pengantar dengan placeholder otomatis <code className="rounded bg-slate-100 px-1">{"{nama}"}</code>,{" "}
            <code className="rounded bg-slate-100 px-1">{"{kota}"}</code>, dan{" "}
            <code className="rounded bg-slate-100 px-1">{"{link}"}</code>.
          </p>
        </div>

        {/* Autosave badge */}
        <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold">
          {saveState === "saving" && (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              <span className="text-slate-600">{dict.common.saving}</span>
            </>
          )}
          {saveState === "saved" && (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-emerald-700">{dict.common.saved}</span>
            </>
          )}
          {saveState === "error" && (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
              <span className="text-red-700">{dict.common.saveFailed}</span>
            </>
          )}
          {saveState === "idle" && <span className="text-slate-400">Autosave aktif</span>}
        </div>
      </div>

      {/* Template Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {templates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => selectTemplate(tpl)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              tpl.id === selectedTemplateId
                ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>{tpl.name}</span>
            {tpl.isActive && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  tpl.id === selectedTemplateId ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700"
                }`}
              >
                Aktif
              </span>
            )}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setShowNewTpl((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-teal-400 hover:text-teal-700"
        >
          <Plus className="h-3.5 w-3.5" /> Template Baru
        </button>
      </div>

      {showNewTpl && (
        <form onSubmit={handleCreateTemplate} className="flex max-w-md gap-2">
          <input
            type="text"
            required
            placeholder="Nama template baru (cth. Rekan Kantor)"
            value={newTplName}
            onChange={(e) => setNewTplName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Simpan
          </button>
        </form>
      )}

      {/* Two-Column Editor & Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Editor */}
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-teal-500"
            />
            <div className="flex items-center gap-2">
              {currentTpl && !currentTpl.isActive && (
                <button
                  type="button"
                  onClick={handleSetActive}
                  className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Jadikan Aktif
                </button>
              )}
              {templates.length > 1 && selectedTemplateId && (
                <button
                  type="button"
                  onClick={() => handleDeleteTemplate(selectedTemplateId)}
                  className="rounded-lg border border-slate-200 p-1.5 text-red-500 hover:bg-red-50"
                  title="Hapus template"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Placeholder helper chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Sisipkan placeholder:</span>
            {["{nama}", "{kota}", "{link}"].map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => {
                  if (ph === "{link}" && draftBody.includes("{link}")) {
                    toast("Placeholder {link} sudah ada di dalam pesan.", "info");
                    return;
                  }
                  setDraftBody((prev) => `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${ph}`);
                }}
                className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700 hover:bg-teal-100"
              >
                {ph}
              </button>
            ))}
          </div>

          {saveError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {saveError}
            </div>
          )}

          {!analysis.hasLinkPlaceholder && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Peringatan: Placeholder <strong>{"{link}"}</strong> belum tercantum. Tamu mungkin tidak menerima tautan undangan personal.
              </span>
            </div>
          )}

          <textarea
            rows={14}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            className="w-full rounded-xl border border-slate-200 p-4 text-sm leading-relaxed text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        {/* Right Live Preview */}
        <div className="flex flex-col space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Preview Pesan WhatsApp</h2>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Uji dengan Data Tamu</label>
            <select
              value={previewGuestId}
              onChange={(e) => setPreviewGuestId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium outline-none focus:border-teal-500"
            >
              <option value="sample">Contoh Tamu (Bapak Ahmad & Keluarga — Jakarta)</option>
              {guests.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.fullName} {g.location ? `(${g.location})` : "(tanpa kota)"}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 rounded-2xl border border-emerald-200 bg-[#efeae2] p-4">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <div className="h-6 w-6 rounded-full bg-teal-600" />
              <span>{activePreviewGuest.fullName}</span>
            </div>
            <div className="whitespace-pre-wrap break-words rounded-2xl rounded-tl-none bg-white p-3.5 text-[13px] leading-relaxed text-slate-800 shadow-xs">
              {renderedPreview}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(renderedPreview);
                toast("Pesan preview tersalin.", "success");
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" /> {dict.common.copyMessage}
            </button>
            <button
              type="button"
              disabled={!activePreviewGuest.whatsappNumber}
              onClick={() => {
                if (!activePreviewGuest.whatsappNumber) return;
                window.open(
                  buildWhatsAppUrl(activePreviewGuest.whatsappNumber, renderedPreview),
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-500"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Tes Buka WA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
