"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Archive,
  CalendarDays,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  MessageSquareText,
  MessagesSquare,
  Save,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface EventDetail {
  id: string;
  title: string;
  hostNames: string;
  categoryIcon: string;
  eventDate: string | null;
  startTime: string | null;
  endTime: string | null;
  venueName: string | null;
  venueAddress: string | null;
  description: string | null;
  publicSlug: string;
  linkMode: "EXTERNAL_URL" | "BUILTIN_GUESTBOOK";
  externalBaseUrl: string | null;
  externalGuestParam: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  rsvpEnabled: boolean;
  guestbookEnabled: boolean;
}

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user, dict, refreshEvents, toast } = useApp();

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [metrics, setMetrics] = useState({
    totalGuests: 0,
    withPhoneCount: 0,
    waOpenedCount: 0,
    rsvpAttending: 0,
    rsvpNotAttending: 0,
    rsvpMaybe: 0,
    rsvpPending: 0,
    wishesCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}`, { cache: "no-store" });
      if (!res.ok) {
        toast("Acara tidak ditemukan.", "error");
        return;
      }
      const data = await res.json();
      setEvent(data.event);
      setMetrics(data.metrics);
    } finally {
      setLoading(false);
    }
  }, [eventId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!event) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: event.title,
          hostNames: event.hostNames,
          eventDate: event.eventDate,
          startTime: event.startTime,
          endTime: event.endTime,
          venueName: event.venueName,
          venueAddress: event.venueAddress,
          description: event.description,
          linkMode: event.linkMode,
          externalBaseUrl: event.externalBaseUrl,
          externalGuestParam: event.externalGuestParam,
          rsvpEnabled: event.rsvpEnabled,
          guestbookEnabled: event.guestbookEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Gagal menyimpan perubahan.", "error");
        return;
      }
      setEvent(data.event);
      await refreshEvents();
      toast("Perubahan acara tersimpan.", "success");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(nextStatus: "PUBLISHED" | "DRAFT" | "ARCHIVED") {
    if (!event) return;
    if (nextStatus === "ARCHIVED" && !window.confirm("Arsipkan acara ini?")) return;
    const res = await fetch(`/api/events/${event.id}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal mengubah status.", "error");
      return;
    }
    setEvent(data.event);
    await refreshEvents();
    toast(`Status acara diubah ke ${nextStatus}.`, "success");
  }

  if (loading || !event) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {dict.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{event.title}</h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                event.status === "PUBLISHED"
                  ? "bg-emerald-50 text-emerald-700"
                  : event.status === "ARCHIVED"
                    ? "bg-slate-100 text-slate-500"
                    : "bg-amber-50 text-amber-700"
              }`}
            >
              {event.status}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{event.hostNames}</span>
            {event.eventDate && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" /> {event.eventDate}
              </span>
            )}
            {event.venueName && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {event.venueName}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {event.status === "PUBLISHED" ? (
            <button
              type="button"
              onClick={() => handleStatusChange("DRAFT")}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {dict.common.unpublish}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleStatusChange("PUBLISHED")}
              className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              {dict.common.publishNow}
            </button>
          )}
          {user.role === "OWNER" && event.status !== "ARCHIVED" && (
            <button
              type="button"
              onClick={() => handleStatusChange("ARCHIVED")}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Archive className="h-3.5 w-3.5" /> {dict.common.archive}
            </button>
          )}
        </div>
      </div>

      {/* Quick navigation cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          href={`/events/${event.id}/guests`}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-teal-300"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{metrics.totalGuests} Tamu</div>
            <div className="text-xs text-slate-500">{metrics.waOpenedCount} {dict.wa.openedLabel}</div>
          </div>
        </Link>
        <Link
          href={`/events/${event.id}/messages`}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-teal-300"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{dict.nav.messages}</div>
            <div className="text-xs text-slate-500">Default, Muslim 1, Muslim 2</div>
          </div>
        </Link>
      </div>

      {/* Edit form */}
      <form onSubmit={handleSave} className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Pengaturan Acara & Mode Tautan</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Nama Acara</label>
            <input
              type="text"
              value={event.title}
              onChange={(e) => setEvent({ ...event, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Penyelenggara / Mempelai</label>
            <input
              type="text"
              value={event.hostNames}
              onChange={(e) => setEvent({ ...event, hostNames: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Tanggal</label>
            <input
              type="date"
              value={event.eventDate || ""}
              onChange={(e) => setEvent({ ...event, eventDate: e.target.value || null })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1.5 block whitespace-nowrap text-xs font-semibold text-slate-700">Mulai</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={5}
                placeholder="09:00"
                value={event.startTime || ""}
                onChange={(e) => setEvent({ ...event, startTime: e.target.value || null })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-1">
                <label className="whitespace-nowrap text-xs font-semibold text-slate-700">Selesai</label>
                <label className="flex cursor-pointer items-center gap-1 text-[10px] font-medium text-teal-700">
                  <input
                    type="checkbox"
                    checked={event.endTime === "Selesai"}
                    onChange={(e) =>
                      setEvent({ ...event, endTime: e.target.checked ? "Selesai" : null })
                    }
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
                disabled={event.endTime === "Selesai"}
                value={event.endTime || ""}
                onChange={(e) => setEvent({ ...event, endTime: e.target.value || null })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Nama Tempat</label>
            <input
              type="text"
              value={event.venueName || ""}
              onChange={(e) => setEvent({ ...event, venueName: e.target.value || null })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Alamat Lengkap</label>
            <input
              type="text"
              value={event.venueAddress || ""}
              onChange={(e) => setEvent({ ...event, venueAddress: e.target.value || null })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Deskripsi</label>
          <textarea
            rows={3}
            value={event.description || ""}
            onChange={(e) => setEvent({ ...event, description: e.target.value || null })}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>

        {/* Link mode config */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="mb-2.5 text-xs font-bold text-slate-800">Mode Tautan Personal ({`{link}`})</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setEvent({ ...event, linkMode: "EXTERNAL_URL" })}
              className={`rounded-xl border p-3 text-left ${
                event.linkMode === "EXTERNAL_URL"
                  ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ExternalLink className="h-3.5 w-3.5 text-teal-600" /> {dict.linkMode.external}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{dict.linkMode.externalDesc}</p>
            </button>
            <button
              type="button"
              onClick={() => setEvent({ ...event, linkMode: "BUILTIN_GUESTBOOK" })}
              className={`rounded-xl border p-3 text-left ${
                event.linkMode === "BUILTIN_GUESTBOOK"
                  ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-500"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Link2 className="h-3.5 w-3.5 text-teal-600" /> {dict.linkMode.builtin}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">{dict.linkMode.builtinDesc}</p>
            </button>
          </div>

          {event.linkMode === "EXTERNAL_URL" && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">URL Undangan Eksternal</label>
                <input
                  type="url"
                  value={event.externalBaseUrl || ""}
                  onChange={(e) => setEvent({ ...event, externalBaseUrl: e.target.value })}
                  placeholder="https://undanganlevigo.com/acara-kami"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Query Parameter</label>
                <input
                  type="text"
                  value={event.externalGuestParam}
                  onChange={(e) => setEvent({ ...event, externalGuestParam: e.target.value })}
                  placeholder="to"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Public toggles */}
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={event.rsvpEnabled}
              onChange={(e) => setEvent({ ...event, rsvpEnabled: e.target.checked })}
              className="rounded border-slate-300 text-teal-600"
            />
            Aktifkan form RSVP publik
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={event.guestbookEnabled}
              onChange={(e) => setEvent({ ...event, guestbookEnabled: e.target.checked })}
              className="rounded border-slate-300 text-teal-600"
            />
            Aktifkan buku ucapan publik
          </label>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {dict.common.save}
          </button>
        </div>
      </form>
    </div>
  );
}
