"use client";

import React, { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, MessageCircle, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export interface GuestItem {
  id: string;
  fullName: string;
  whatsappNumber: string | null;
  location: string | null;
  notes: string | null;
  status: string;
  invitationLink: string;
  guestbookLink: string;
  renderedMessage: string;
  whatsappUrl: string | null;
  rsvp: { response: string; updatedAt: string } | null;
  lastShare: { channel: string; outcome: string; initiatedAt: string } | null;
  waOpenedAt: string | null;
  createdAt: string;
}

export function BulkShareDrawer({
  guests,
  open,
  onClose,
  onShared,
}: {
  guests: GuestItem[];
  open: boolean;
  onClose: () => void;
  onShared: (guestId: string) => void;
}) {
  const { dict, toast } = useApp();
  const [index, setIndex] = useState(0);
  const [doneIds, setDoneIds] = useState<string[]>([]);

  if (!open || guests.length === 0) return null;
  const safeIndex = Math.min(index, guests.length - 1);
  const current = guests[safeIndex];
  const isDone = doneIds.includes(current.id);

  async function handleOpenWa() {
    if (!current.whatsappNumber) {
      toast("Nomor WhatsApp belum diisi. Gunakan Salin Pesan.", "info");
      return;
    }
    try {
      const res = await fetch(`/api/guests/${current.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "WHATSAPP", outcome: "OPENED" }),
      });
      const data = await res.json();
      if (data.whatsappUrl) {
        window.open(data.whatsappUrl, "_blank", "noopener,noreferrer");
        setDoneIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
        onShared(current.id);
        toast(`WhatsApp dibuka untuk ${current.fullName}. Silakan tekan Kirim di WhatsApp.`, "success");
      }
    } catch {
      toast("Gagal menyiapkan link WhatsApp.", "error");
    }
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(current.renderedMessage);
      await fetch(`/api/guests/${current.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "COPY_MESSAGE", outcome: "COPIED" }),
      });
      setDoneIds((prev) => (prev.includes(current.id) ? prev : [...prev, current.id]));
      toast("Pesan personal tersalin.", "success");
    } catch {
      toast("Gagal menyalin pesan.", "error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{dict.wa.queueTitle}</h2>
            <p className="text-xs text-slate-500">
              {safeIndex + 1} / {guests.length} · {doneIds.length} diproses
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-amber-100 bg-amber-50/70 px-5 py-2.5 text-[11px] leading-relaxed text-amber-900">
          {dict.wa.disclaimer}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Progress */}
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-600 transition-all"
              style={{ width: `${Math.round(((safeIndex + 1) / guests.length) * 100)}%` }}
            />
          </div>

          {/* Current guest card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">{current.fullName}</div>
              {isDone && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <Check className="h-3 w-3" /> Diproses
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {current.location || "Tanpa kota"} · {current.whatsappNumber ? `+${current.whatsappNumber}` : "Nomor WA kosong"}
            </div>
          </div>

          {/* Preview bubble */}
          <div className="rounded-2xl border border-emerald-200 bg-[#efeae2] p-4">
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              Preview Pesan
            </div>
            <div className="whitespace-pre-wrap rounded-xl rounded-tl-none bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-xs">
              {current.renderedMessage}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!current.whatsappNumber}
              onClick={handleOpenWa}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <MessageCircle className="h-4 w-4" />
              {current.whatsappNumber ? dict.wa.openWa : "Nomor WhatsApp Belum Ada"}
            </button>
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-4 w-4" />
              {dict.common.copyMessage}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" /> Sebelumnya
          </button>
          <button
            type="button"
            disabled={safeIndex >= guests.length - 1}
            onClick={() => setIndex((i) => Math.min(guests.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {dict.wa.markNext} <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
