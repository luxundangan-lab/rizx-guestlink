"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ExternalLink, Link2, Plus, Search } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { EventCategoryIcon, getEventIconTone } from "@/components/ui/EventIcon";

export default function EventsPage() {
  const { events, dict, openWizard, setActiveEventId } = useApp();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED">("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.hostNames.toLowerCase().includes(q) ||
        (ev.venueName || "").toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.events}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola grup/campaign undangan, mode tautan, daftar tamu, dan template WhatsApp.
          </p>
        </div>
        <button
          type="button"
          onClick={openWizard}
          className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
        >
          {dict.nav.createEvent}
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari acara..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? "bg-teal-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st === "ALL" ? dict.common.all : st === "PUBLISHED" ? dict.common.published : st === "DRAFT" ? dict.common.draft : dict.common.archived}
            </button>
          ))}
        </div>
      </div>

      {/* Campaign Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:border-teal-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${getEventIconTone(ev.categoryIcon)}`}>
                <EventCategoryIcon icon={ev.categoryIcon} className="h-5 w-5" />
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  ev.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700"
                    : ev.status === "ARCHIVED"
                      ? "bg-slate-100 text-slate-500"
                      : "bg-amber-50 text-amber-700"
                }`}
              >
                {ev.status === "PUBLISHED" ? dict.common.published : ev.status === "ARCHIVED" ? dict.common.archived : dict.common.draft}
              </span>
            </div>

            <Link
              href={`/events/${ev.id}`}
              onClick={() => setActiveEventId(ev.id)}
              className="mt-3 text-base font-bold text-slate-900 hover:text-teal-700"
            >
              {ev.title}
            </Link>
            <p className="mt-0.5 text-xs text-slate-500">{ev.hostNames}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" />
                {ev.eventDate || "Belum diatur"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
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
            </div>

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
                <div className="text-[11px] text-slate-500">{dict.rsvp.attending}</div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 pt-1">
              <Link
                href={`/events/${ev.id}/guests`}
                onClick={() => setActiveEventId(ev.id)}
                className="flex-1 rounded-xl bg-teal-600 py-2 text-center text-xs font-semibold text-white hover:bg-teal-700"
              >
                Kelola & Share WA
              </Link>
              <Link
                href={`/events/${ev.id}`}
                onClick={() => setActiveEventId(ev.id)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Detail
              </Link>
            </div>
          </div>
        ))}

        {/* Dashed New Group card */}
        <button
          type="button"
          onClick={openWizard}
          className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-center transition-colors hover:border-teal-400 hover:bg-teal-50/40"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-600">
            <Plus className="h-6 w-6" />
          </div>
          <div className="mt-3 text-sm font-bold text-teal-700">{dict.nav.createEvent}</div>
          <div className="mt-1 text-xs text-slate-500">Atur detail, template pesan & daftar tamu</div>
        </button>
      </div>
    </div>
  );
}
