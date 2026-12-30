"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Link2,
  MessageCircle,
  MessageSquareHeart,
  Plus,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { EventCategoryIcon, getEventIconTone } from "@/components/ui/EventIcon";

interface RecentShare {
  id: string;
  channel: string;
  outcome: string;
  initiatedAt: string;
  guest: { fullName: string; event: { id: string; title: string } };
  actor: { name: string } | null;
}

interface RecentRsvp {
  id: string;
  response: string;
  updatedAt: string;
  guest: { fullName: string; event: { id: string; title: string } };
}

export default function DashboardOverviewPage() {
  const { events, dict, openWizard, setActiveEventId } = useApp();
  const [recentShares, setRecentShares] = useState<RecentShare[]>([]);
  const [recentRsvps, setRecentRsvps] = useState<RecentRsvp[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/events", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRecentShares(data.recentShares ?? []);
        setRecentRsvps(data.recentRsvps ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [events.length]);

  const totals = events.reduce(
    (acc, ev) => {
      acc.guests += ev.metrics.totalGuests;
      acc.waOpened += ev.metrics.waOpenedCount;
      acc.attending += ev.metrics.rsvpAttending;
      acc.wishes += ev.metrics.wishesCount;
      return acc;
    },
    { guests: 0, waOpened: 0, attending: 0, wishes: 0 },
  );

  const activeEvents = events.filter((e) => e.status !== "ARCHIVED").slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.overview}</h1>
        <p className="mt-1 text-sm text-slate-500">{dict.tagline}</p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Acara</span>
            <CalendarDays className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{events.length}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">campaign undangan</div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Tamu</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totals.guests}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">dari {events.length} acara</div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{dict.wa.openedLabel}</span>
            <MessageCircle className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totals.waOpened}</div>
          <div className="mt-0.5 text-[11px] text-slate-400">aksi buka WhatsApp</div>
        </div>
      </div>

      {/* Honest WA disclaimer */}
      <div className="rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-xs leading-relaxed text-teal-900">
        {dict.wa.disclaimer}
      </div>

      {/* Active Invitation Campaigns */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Acara / Invitation Campaign</h2>
          <Link
            href="/events"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            Lihat semua <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeEvents.map((ev) => (
            <Link
              key={ev.id}
              href={`/events/${ev.id}/guests`}
              onClick={() => setActiveEventId(ev.id)}
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-teal-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${getEventIconTone(ev.categoryIcon)}`}>
                  <EventCategoryIcon icon={ev.categoryIcon} className="h-5 w-5" />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {ev.linkMode === "EXTERNAL_URL" ? (
                      <>
                        <ExternalLink className="h-3 w-3" /> {dict.linkMode.external}
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3 w-3" /> {dict.linkMode.builtin}
                      </>
                    )}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ev.status === "PUBLISHED"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {ev.status === "PUBLISHED" ? dict.common.published : dict.common.draft}
                  </span>
                </div>
              </div>

              <h3 className="mt-3 text-base font-bold text-slate-900 group-hover:text-teal-700">{ev.title}</h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" />
                {ev.eventDate || "Tanggal belum diatur"} · {ev.venueName || ev.hostNames}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                <div>
                  <div className="text-base font-bold text-slate-900">{ev.metrics.totalGuests}</div>
                  <div className="text-[11px] text-slate-500">Tamu</div>
                </div>
                <div>
                  <div className="text-base font-bold text-teal-700">{ev.metrics.waOpenedCount}</div>
                  <div className="text-[11px] text-slate-500">{dict.wa.openedLabel}</div>
                </div>
                <div>
                  <div className="text-base font-bold text-emerald-700">{ev.metrics.rsvpAttending}</div>
                  <div className="text-[11px] text-slate-500">RSVP {dict.rsvp.attending}</div>
                </div>
              </div>
            </Link>
          ))}

          {/* Dashed create card (Reference B style) */}
          <button
            type="button"
            onClick={openWizard}
            className="flex min-h-[180px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-center transition-colors hover:border-teal-400 hover:bg-teal-50/40"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-600">
              <Plus className="h-5 w-5" />
            </div>
            <div className="mt-3 text-sm font-bold text-teal-700">{dict.nav.createEvent}</div>
            <div className="mt-1 text-xs text-slate-500">Siapkan link eksternal atau buku tamu baru</div>
          </button>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900">Aktivitas Bagikan Terbaru</h3>
        {recentShares.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">Belum ada aksi bagikan WhatsApp.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {recentShares.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-800">{s.guest.fullName}</div>
                  <div className="truncate text-slate-500">{s.guest.event.title}</div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="inline-block rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                    {s.channel === "WHATSAPP" ? dict.wa.openedLabel : s.channel}
                  </span>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {new Date(s.initiatedAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
