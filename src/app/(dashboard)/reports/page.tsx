"use client";

import React from "react";
import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export default function ReportsPage() {
  const { events, dict } = useApp();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.reports}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Unduh daftar tamu beserta link personal dan rekap RSVP/ucapan dalam format CSV yang aman untuk Excel.
        </p>
      </div>

      <div className="rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
        {dict.wa.disclaimer}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Acara</th>
                <th className="px-4 py-3">Tamu</th>
                <th className="px-4 py-3">{dict.wa.openedLabel}</th>
                <th className="px-4 py-3">{dict.rsvp.attending}</th>
                <th className="px-4 py-3">Ucapan</th>
                <th className="px-4 py-3 text-right">Export</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                    {dict.nav.noEvents}
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3.5">
                      <Link href={`/events/${ev.id}`} className="font-semibold text-slate-900 hover:text-teal-700">
                        {ev.title}
                      </Link>
                      <div className="text-xs text-slate-500">{ev.eventDate || "-"}</div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800">{ev.metrics.totalGuests}</td>
                    <td className="px-4 py-3.5 font-semibold text-teal-700">{ev.metrics.waOpenedCount}</td>
                    <td className="px-4 py-3.5 font-semibold text-emerald-700">{ev.metrics.rsvpAttending}</td>
                    <td className="px-4 py-3.5 text-slate-700">{ev.metrics.wishesCount}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <a
                          href={`/api/events/${ev.id}/export?type=guests`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" /> Tamu
                        </a>
                        <a
                          href={`/api/events/${ev.id}/export?type=responses`}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" /> RSVP
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
