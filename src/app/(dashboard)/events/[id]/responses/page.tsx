"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Eye, EyeOff, Loader2, Search, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface RsvpItem {
  guestId: string;
  fullName: string;
  location: string | null;
  response: "ATTENDING" | "NOT_ATTENDING" | "MAYBE" | "PENDING";
  updatedAt: string | null;
}

interface WishItem {
  id: string;
  displayName: string;
  message: string;
  moderationStatus: "VISIBLE" | "HIDDEN" | "PENDING";
  rsvpResponse: string;
  createdAt: string;
}

export default function EventResponsesPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user, dict, toast } = useApp();

  const [summary, setSummary] = useState({
    totalGuests: 0,
    attending: 0,
    notAttending: 0,
    maybe: 0,
    pending: 0,
    wishesTotal: 0,
    wishesVisible: 0,
  });
  const [rsvps, setRsvps] = useState<RsvpItem[]>([]);
  const [messages, setMessages] = useState<WishItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"wishes" | "rsvp">("wishes");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: statusFilter,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await fetch(`/api/events/${eventId}/responses?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setSummary(data.summary);
      setRsvps(data.rsvps ?? []);
      setMessages(data.messages ?? []);
    } finally {
      setLoading(false);
    }
  }, [eventId, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  async function toggleModeration(wish: WishItem) {
    const next = wish.moderationStatus === "HIDDEN" ? "VISIBLE" : "HIDDEN";
    const res = await fetch(`/api/messages/${wish.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moderationStatus: next }),
    });
    if (!res.ok) {
      toast("Gagal mengubah status moderasi.", "error");
      return;
    }
    toast(next === "HIDDEN" ? "Ucapan disembunyikan." : "Ucapan ditampilkan.", "success");
    load();
  }

  async function deleteWish(wish: WishItem) {
    if (!window.confirm(`Hapus permanen ucapan dari "${wish.displayName}"?`)) return;
    const res = await fetch(`/api/messages/${wish.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal menghapus ucapan.", "error");
      return;
    }
    toast("Ucapan dihapus.", "success");
    load();
  }

  function renderRsvpBadge(response: string) {
    if (response === "ATTENDING") {
      return <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">{dict.rsvp.attending}</span>;
    }
    if (response === "NOT_ATTENDING") {
      return <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">{dict.rsvp.notAttending}</span>;
    }
    if (response === "MAYBE") {
      return <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">{dict.rsvp.maybe}</span>;
    }
    return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">{dict.rsvp.pending}</span>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.responses}</h1>
          <p className="mt-1 text-sm text-slate-500">Pantau konfirmasi kehadiran dan moderasi ucapan tamu.</p>
        </div>
        <a
          href={`/api/events/${eventId}/export?type=responses`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 sm:text-sm"
        >
          <Download className="h-4 w-4" />
          {dict.common.exportCsv}
        </a>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
          <div className="text-xs font-medium text-emerald-700">{dict.rsvp.attending}</div>
          <div className="mt-1 text-2xl font-bold text-emerald-900">{summary.attending}</div>
        </div>
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
          <div className="text-xs font-medium text-indigo-700">{dict.rsvp.notAttending}</div>
          <div className="mt-1 text-2xl font-bold text-indigo-900">{summary.notAttending}</div>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
          <div className="text-xs font-medium text-amber-700">{dict.rsvp.maybe}</div>
          <div className="mt-1 text-2xl font-bold text-amber-900">{summary.maybe}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">{dict.rsvp.pending}</div>
          <div className="mt-1 text-2xl font-bold text-slate-800">{summary.pending}</div>
        </div>
        <div className="col-span-2 rounded-2xl border border-teal-100 bg-teal-50/60 p-4 sm:col-span-1">
          <div className="text-xs font-medium text-teal-700">Ucapan Masuk</div>
          <div className="mt-1 text-2xl font-bold text-teal-900">{summary.wishesTotal}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("wishes")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "wishes" ? "bg-teal-600 text-white" : "text-slate-600"
            }`}
          >
            Ucapan ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("rsvp")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "rsvp" ? "bg-teal-600 text-white" : "text-slate-600"
            }`}
          >
            Daftar RSVP ({rsvps.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama tamu..."
              className="rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-teal-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Status</option>
            <option value="ATTENDING">{dict.rsvp.attending}</option>
            <option value="NOT_ATTENDING">{dict.rsvp.notAttending}</option>
            <option value="MAYBE">{dict.rsvp.maybe}</option>
            <option value="PENDING">{dict.rsvp.pending}</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" /> {dict.common.loading}
            </div>
          ) : tab === "wishes" ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Konfirmasi</th>
                  <th className="px-4 py-3">Ucapan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Moderasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-400">
                      Belum ada ucapan masuk.
                    </td>
                  </tr>
                ) : (
                  messages.map((m) => (
                    <tr key={m.id} className={m.moderationStatus === "HIDDEN" ? "bg-slate-50/70 opacity-70" : ""}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{m.displayName}</td>
                      <td className="px-4 py-3">{renderRsvpBadge(m.rsvpResponse)}</td>
                      <td className="max-w-md px-4 py-3 text-xs leading-relaxed text-slate-700">{m.message}</td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            m.moderationStatus === "HIDDEN"
                              ? "bg-slate-200 text-slate-600"
                              : "bg-teal-50 text-teal-700"
                          }`}
                        >
                          {m.moderationStatus === "HIDDEN" ? "Disembunyikan" : "Tampil"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleModeration(m)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {m.moderationStatus === "HIDDEN" ? (
                              <>
                                <Eye className="h-3.5 w-3.5" /> Tampilkan
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" /> Sembunyikan
                              </>
                            )}
                          </button>
                          {user.role === "OWNER" && (
                            <button
                              type="button"
                              onClick={() => deleteWish(m)}
                              className="rounded-lg border border-slate-200 p-1.5 text-red-500 hover:bg-red-50"
                              title="Hapus permanen (Owner)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nama Tamu</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3">Konfirmasi</th>
                  <th className="px-4 py-3">Waktu Respons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rsvps.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-400">
                      Tidak ada data RSVP sesuai filter.
                    </td>
                  </tr>
                ) : (
                  rsvps.map((r) => (
                    <tr key={r.guestId}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.fullName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{r.location || "-"}</td>
                      <td className="px-4 py-3">{renderRsvpBadge(r.response)}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {r.updatedAt ? new Date(r.updatedAt).toLocaleString("id-ID") : "-"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
