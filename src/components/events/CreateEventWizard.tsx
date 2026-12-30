"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { DEFAULT_TEMPLATES, renderInvitationMessage } from "@/lib/template";
import { EventCategoryIcon } from "@/components/ui/EventIcon";

const ICONS = ["heart", "calendar", "users", "gift", "sparkles", "mail"] as const;

interface QuickGuestDraft {
  fullName: string;
  location: string;
  whatsappNumber: string;
}

export function CreateEventWizard() {
  const router = useRouter();
  const { wizardOpen, closeWizard, refreshEvents, setActiveEventId, toast, dict } = useApp();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Details & link mode
  const [title, setTitle] = useState("");
  const [hostNames, setHostNames] = useState("");
  const [categoryIcon, setCategoryIcon] = useState<(typeof ICONS)[number]>("heart");
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [venueName, setVenueName] = useState("");
  const [description, setDescription] = useState("");
  const [linkMode, setLinkMode] = useState<"EXTERNAL_URL" | "BUILTIN_GUESTBOOK">("EXTERNAL_URL");
  const [externalBaseUrl, setExternalBaseUrl] = useState("");
  const [externalGuestParam, setExternalGuestParam] = useState("to");

  // Step 2: Message template
  const [selectedPreset, setSelectedPreset] = useState(DEFAULT_TEMPLATES[0].name);
  const [templateBody, setTemplateBody] = useState(DEFAULT_TEMPLATES[0].body);

  // Step 3: Initial guests (optional)
  const [draftGuests, setDraftGuests] = useState<QuickGuestDraft[]>([]);
  const [gName, setGName] = useState("");
  const [gLocation, setGLocation] = useState("");
  const [gPhone, setGPhone] = useState("");

  if (!wizardOpen) return null;

  function resetAll() {
    setStep(1);
    setError(null);
    setTitle("");
    setHostNames("");
    setCategoryIcon("heart");
    setEventDate("");
    setStartTime("");
    setEndTime("");
    setVenueName("");
    setDescription("");
    setLinkMode("EXTERNAL_URL");
    setExternalBaseUrl("");
    setExternalGuestParam("to");
    setSelectedPreset(DEFAULT_TEMPLATES[0].name);
    setTemplateBody(DEFAULT_TEMPLATES[0].body);
    setDraftGuests([]);
    setGName("");
    setGLocation("");
    setGPhone("");
  }

  function handleClose() {
    if (submitting) return;
    closeWizard();
  }

  function handleNextFromStep1() {
    if (title.trim().length < 2) {
      setError("Judul acara minimal 2 karakter.");
      return;
    }
    if (hostNames.trim().length < 2) {
      setError("Nama penyelenggara / mempelai wajib diisi.");
      return;
    }
    if (linkMode === "EXTERNAL_URL" && externalBaseUrl.trim()) {
      try {
        const u = new URL(externalBaseUrl.trim());
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          setError("URL undangan eksternal harus diawali https:// atau http://");
          return;
        }
      } catch {
        setError("Format URL undangan eksternal tidak valid.");
        return;
      }
    }
    setError(null);
    setStep(2);
  }

  function handleAddQuickGuest() {
    if (!gName.trim()) return;
    setDraftGuests((prev) => [
      ...prev,
      { fullName: gName.trim(), location: gLocation.trim(), whatsappNumber: gPhone.trim() },
    ]);
    setGName("");
    setGLocation("");
    setGPhone("");
  }

  async function handleSubmit(publishStatus: "DRAFT" | "PUBLISHED") {
    setError(null);
    setSubmitting(true);
    try {
      const createRes = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          hostNames: hostNames.trim(),
          categoryIcon,
          eventDate: eventDate || null,
          startTime: startTime || null,
          endTime: endTime || null,
          venueName: venueName.trim() || null,
          description: description.trim() || null,
          linkMode,
          externalBaseUrl: linkMode === "EXTERNAL_URL" ? externalBaseUrl.trim() || null : null,
          externalGuestParam: externalGuestParam.trim() || "to",
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) {
        setError(createData.error || "Gagal membuat acara.");
        setSubmitting(false);
        return;
      }

      const eventId: string = createData.event.id;
      const createdTemplates: Array<{ id: string; name: string }> = createData.event.templates || [];

      // Save selected active template edits
      const matchingTpl = createdTemplates.find((t) => t.name === selectedPreset);
      if (matchingTpl) {
        await fetch(`/api/events/${eventId}/templates/${matchingTpl.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: templateBody, isActive: true }),
        });
      }

      // Add optional initial guests
      for (const guest of draftGuests) {
        await fetch(`/api/events/${eventId}/guests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: guest.fullName,
            location: guest.location || null,
            whatsappNumber: guest.whatsappNumber || null,
          }),
        });
      }

      if (publishStatus === "PUBLISHED") {
        await fetch(`/api/events/${eventId}/publish`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "PUBLISHED" }),
        });
      }

      await refreshEvents();
      setActiveEventId(eventId);
      resetAll();
      closeWizard();
      toast(
        publishStatus === "PUBLISHED"
          ? "Undangan berhasil dibuat & dipublikasikan!"
          : "Undangan tersimpan sebagai Draft.",
        "success",
      );
      router.push(`/events/${eventId}/guests`);
    } catch {
      setError("Terjadi kesalahan jaringan saat membuat acara.");
    } finally {
      setSubmitting(false);
    }
  }

  const previewLink =
    linkMode === "EXTERNAL_URL" && externalBaseUrl.trim()
      ? `${externalBaseUrl.trim()}?${externalGuestParam || "to"}=Bapak%20Ahmad`
      : "https://rizx-guestlink.app/i/contoh-token";

  const previewMessage = renderInvitationMessage(templateBody, {
    nama: "Bapak Ahmad & Keluarga",
    kota: "Jakarta",
    link: previewLink,
  });

  const steps = [
    { num: 1, label: "Detail Acara" },
    { num: 2, label: "Pesan WA" },
    { num: 3, label: "Tamu Awal" },
    { num: 4, label: "Review" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={handleClose} />

      <div
        className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wizard-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label={dict.common.close}
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <h2 id="wizard-title" className="text-base font-bold text-slate-900">
                Buat Undangan Baru
              </h2>
              <p className="text-xs text-slate-500">Langkah {step} dari 4</p>
            </div>
          </div>
        </div>

        {/* Stepper */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          <div className="flex items-center justify-between gap-2">
            {steps.map((s, idx) => {
              const done = step > s.num;
              const active = step === s.num;
              return (
                <React.Fragment key={s.num}>
                  <button
                    type="button"
                    onClick={() => (s.num < step ? setStep(s.num as 1 | 2 | 3 | 4) : null)}
                    className={`flex items-center gap-2 text-xs font-semibold ${
                      active ? "text-teal-700" : done ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                        active
                          ? "bg-teal-600 text-white"
                          : done
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : s.num}
                    </span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {idx < steps.length - 1 && (
                    <div className={`h-0.5 flex-1 rounded ${step > s.num ? "bg-teal-500" : "bg-slate-200"}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Acara / Campaign <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="cth. Pernikahan Budi & Sari"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Penyelenggara / Mempelai <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={hostNames}
                  onChange={(e) => setHostNames(e.target.value)}
                  placeholder="cth. Budi Santoso & Sari Dewi"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block whitespace-nowrap text-xs font-semibold text-slate-700">Mulai</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="09:00"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-1">
                    <label className="whitespace-nowrap text-xs font-semibold text-slate-700">Selesai</label>
                    <label className="flex cursor-pointer items-center gap-1 text-[10px] font-medium text-teal-700">
                      <input
                        type="checkbox"
                        checked={endTime === "Selesai"}
                        onChange={(e) => setEndTime(e.target.checked ? "Selesai" : "")}
                        className="rounded border-slate-300 text-teal-600"
                      />
                      Sampai selesai
                    </label>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={7}
                    placeholder="14:00"
                    disabled={endTime === "Selesai"}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Lokasi Acara</label>
                <input
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="cth. Gedung Serbaguna Jakarta"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan informasi untuk tamu..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              {/* Link mode picker */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="mb-2.5 text-xs font-bold text-slate-800">Mode Tautan Undangan ({`{link}`})</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setLinkMode("EXTERNAL_URL")}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      linkMode === "EXTERNAL_URL"
                        ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <ExternalLink className="h-3.5 w-3.5 text-teal-600" />
                      {dict.linkMode.external}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      {dict.linkMode.externalDesc}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkMode("BUILTIN_GUESTBOOK")}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      linkMode === "BUILTIN_GUESTBOOK"
                        ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <Link2 className="h-3.5 w-3.5 text-teal-600" />
                      {dict.linkMode.builtin}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      {dict.linkMode.builtinDesc}
                    </p>
                  </button>
                </div>

                {linkMode === "EXTERNAL_URL" && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        URL Undangan Eksternal
                      </label>
                      <input
                        type="url"
                        value={externalBaseUrl}
                        onChange={(e) => setExternalBaseUrl(e.target.value)}
                        placeholder="https://undanganlevigo.com/acara-kami"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Parameter Tamu
                      </label>
                      <input
                        type="text"
                        value={externalGuestParam}
                        onChange={(e) => setExternalGuestParam(e.target.value)}
                        placeholder="to"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Icon selector */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Ikon Acara</label>
                <div className="flex flex-wrap gap-2">
                  {ICONS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setCategoryIcon(icon)}
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                        categoryIcon === icon
                          ? "border-teal-500 bg-teal-50 text-teal-700 ring-1 ring-teal-500"
                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                      aria-label={icon}
                    >
                      <EventCategoryIcon icon={icon} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">Pilih Template Awal</label>
                <div className="flex flex-wrap gap-2">
                  {DEFAULT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      onClick={() => {
                        setSelectedPreset(tpl.name);
                        setTemplateBody(tpl.body);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        selectedPreset === tpl.name
                          ? "border-teal-500 bg-teal-600 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Teks Pengantar WhatsApp</label>
                  <div className="flex gap-1">
                    {["{nama}", "{kota}", "{link}"].map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => {
                          if (ph === "{link}" && templateBody.includes("{link}")) {
                            toast("Placeholder {link} sudah ada di dalam pesan.", "info");
                            return;
                          }
                          setTemplateBody((prev) => `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${ph}`);
                        }}
                        className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-100"
                      >
                        {ph}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={8}
                  value={templateBody}
                  onChange={(e) => setTemplateBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm leading-relaxed outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
                {!templateBody.includes("{link}") && (
                  <p className="mt-1.5 text-xs font-medium text-amber-700">
                    Peringatan: placeholder {"{link}"} belum ada dalam pesan.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-[#efeae2] p-4">
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  Preview WhatsApp
                </div>
                <div className="whitespace-pre-wrap rounded-xl rounded-tl-none bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-xs">
                  {previewMessage}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                Tambahkan beberapa tamu sekarang (opsional). Anda juga dapat mengimpor file CSV/XLSX setelah acara dibuat.
              </p>

              <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Nama lengkap *"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                />
                <input
                  type="text"
                  value={gLocation}
                  onChange={(e) => setGLocation(e.target.value)}
                  placeholder="Kota / lokasi"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={gPhone}
                    onChange={(e) => setGPhone(e.target.value)}
                    placeholder="No. WA (opsional)"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddQuickGuest}
                    className="inline-flex shrink-0 items-center justify-center rounded-lg bg-teal-600 px-2.5 text-white hover:bg-teal-700"
                    aria-label="Add guest"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {draftGuests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
                  Belum ada tamu ditambahkan. Anda bisa melewati langkah ini.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                  {draftGuests.map((g, idx) => (
                    <div key={`${g.fullName}-${idx}`} className="flex items-center justify-between px-3.5 py-2.5">
                      <div>
                        <div className="text-sm font-semibold text-slate-800">{g.fullName}</div>
                        <div className="text-xs text-slate-500">
                          {g.location || "Tanpa kota"} · {g.whatsappNumber || "Tanpa nomor WA"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftGuests((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Remove guest"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Ringkasan Acara</div>
                <div className="mt-2 text-lg font-bold text-slate-900">{title}</div>
                <div className="text-sm text-slate-600">{hostNames}</div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-800">Tanggal:</span> {eventDate || "-"}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Lokasi:</span> {venueName || "-"}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Mode Link:</span>{" "}
                    {linkMode === "EXTERNAL_URL" ? dict.linkMode.external : dict.linkMode.builtin}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Tamu Awal:</span> {draftGuests.length} orang
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 text-xs leading-relaxed text-teal-900">
                <strong>Catatan WhatsApp:</strong> {dict.wa.disclaimer}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-white px-6 py-4">
          <div>
            {step > 1 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep((step - 1) as 1 | 2 | 3 | 4)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {dict.common.back}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {dict.common.cancel}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step === 1 && (
              <button
                type="button"
                onClick={handleNextFromStep1}
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {dict.common.next}
              </button>
            )}
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {dict.common.next}
              </button>
            )}
            {step === 3 && (
              <button
                type="button"
                onClick={() => setStep(4)}
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {dict.common.next}
              </button>
            )}
            {step === 4 && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("DRAFT")}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  {dict.common.saveDraft}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("PUBLISHED")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {dict.common.publishNow}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
