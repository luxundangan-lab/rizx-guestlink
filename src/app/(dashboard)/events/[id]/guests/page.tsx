"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BookUser,
  Check,
  Copy,
  Edit3,
  FileSpreadsheet,
  Link2,
  Loader2,
  MessageCircle,
  MessageSquareText,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatWhatsAppDisplay } from "@/lib/phone";
import { ImportGuestsModal } from "@/components/guests/ImportGuestsModal";
import { BulkShareDrawer, type GuestItem } from "@/components/guests/BulkShareDrawer";

export default function EventGuestsPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { dict, toast, refreshEvents } = useApp();

  const [guests, setGuests] = useState<GuestItem[]>([]);
  const [activeTemplateName, setActiveTemplateName] = useState("Default");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });

  // Inline quick add (<15 seconds!)
  const [newName, setNewName] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [adding, setAdding] = useState(false);

  // Modals & selection
  const [importOpen, setImportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [missingPhoneGuest, setMissingPhoneGuest] = useState<GuestItem | null>(null);
  const [quickPhoneInput, setQuickPhoneInput] = useState("");
  const [editingGuest, setEditingGuest] = useState<GuestItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "25",
        filter,
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await fetch(`/api/events/${eventId}/guests?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) {
        toast("Gagal memuat daftar tamu.", "error");
        return;
      }
      const data = await res.json();
      setGuests(data.guests ?? []);
      setPagination(data.pagination ?? { page: 1, pageSize: 25, total: 0, totalPages: 1 });
      if (data.activeTemplate?.name) setActiveTemplateName(data.activeTemplate.name);
    } finally {
      setLoading(false);
    }
  }, [eventId, page, filter, search, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadGuests();
    }, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadGuests, search]);

  async function handlePickContacts() {
    const nav = navigator as Navigator & {
      contacts?: {
        select: (
          props: string[],
          opts?: { multiple?: boolean },
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };

    if (!nav.contacts || typeof nav.contacts.select !== "function") {
      toast(
        "Pilih kontak langsung hanya didukung di Chrome Android. Di desktop/iPhone, gunakan Import file kontak (.vcf) lewat tombol Import.",
        "info",
      );
      return;
    }

    try {
      const picked = await nav.contacts.select(["name", "tel"], { multiple: true });
      if (!picked || picked.length === 0) return;

      if (picked.length === 1) {
        const c = picked[0];
        setNewName((c.name?.[0] || "").trim());
        setNewPhone((c.tel?.[0] || "").trim());
        toast("Kontak diisi ke form. Klik Tambah untuk menyimpan.", "info");
        return;
      }

      let addedCount = 0;
      for (const c of picked) {
        const fullName = (c.name?.[0] || c.tel?.[0] || "").trim();
        const whatsappNumber = (c.tel?.[0] || "").trim() || null;
        if (!fullName) continue;
        const res = await fetch(`/api/events/${eventId}/guests`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName, whatsappNumber }),
        });
        if (res.ok) addedCount++;
      }
      if (addedCount > 0) {
        toast(`${addedCount} kontak berhasil ditambahkan.`, "success");
        await loadGuests();
        await refreshEvents();
      }
    } catch {
      toast("Akses kontak dibatalkan atau tidak tersedia.", "info");
    }
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      const res = await fetch(`/api/events/${eventId}/guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newName.trim(),
          location: newLocation.trim() || null,
          whatsappNumber: newPhone.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Gagal menambah tamu.", "error");
        return;
      }
      setNewName("");
      setNewLocation("");
      setNewPhone("");
      if (data.duplicateWarning) {
        toast("Tamu ditambahkan (catatan: nomor WhatsApp ini sudah ada pada tamu lain).", "info");
      } else {
        toast("Tamu berhasil ditambahkan.", "success");
      }
      await loadGuests();
      await refreshEvents();
    } finally {
      setAdding(false);
    }
  }

  async function handleShareWhatsApp(guest: GuestItem) {
    if (!guest.whatsappNumber) {
      setQuickPhoneInput("");
      setMissingPhoneGuest(guest);
      return;
    }

    try {
      const res = await fetch(`/api/guests/${guest.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "WHATSAPP", outcome: "OPENED" }),
      });
      const data = await res.json();
      if (!res.ok || !data.whatsappUrl) {
        toast(data.error || "Gagal membuka WhatsApp.", "error");
        return;
      }
      window.open(data.whatsappUrl, "_blank", "noopener,noreferrer");
      toast(`WhatsApp dibuka untuk ${guest.fullName}. Silakan tekan Kirim di WhatsApp.`, "success");
      loadGuests();
      refreshEvents();
    } catch {
      toast("Gagal menyiapkan link WhatsApp.", "error");
    }
  }

  async function handleCopy(guest: GuestItem, mode: "COPY_MESSAGE" | "COPY_LINK") {
    const text = mode === "COPY_LINK" ? guest.invitationLink : guest.renderedMessage;
    try {
      await navigator.clipboard.writeText(text);
      await fetch(`/api/guests/${guest.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: mode, outcome: "COPIED" }),
      }).catch(() => {});
      toast(mode === "COPY_LINK" ? "Tautan undangan tersalin." : "Pesan personal tersalin.", "success");
    } catch {
      toast("Gagal menyalin ke clipboard.", "error");
    }
  }

  async function handleSaveQuickPhoneAndOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!missingPhoneGuest) return;
    if (!quickPhoneInput.trim()) return;
    const patchRes = await fetch(`/api/guests/${missingPhoneGuest.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ whatsappNumber: quickPhoneInput.trim() }),
    });
    const patchData = await patchRes.json();
    if (!patchRes.ok) {
      toast(patchData.error || "Nomor WhatsApp tidak valid.", "error");
      return;
    }
    const updatedGuest = { ...missingPhoneGuest, whatsappNumber: patchData.guest.whatsappNumber };
    setMissingPhoneGuest(null);
    await loadGuests();
    await handleShareWhatsApp(updatedGuest);
  }

  function openEdit(guest: GuestItem) {
    setEditingGuest(guest);
    setEditName(guest.fullName);
    setEditLocation(guest.location || "");
    setEditPhone(guest.whatsappNumber || "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGuest) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/guests/${editingGuest.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editName.trim(),
          location: editLocation.trim() || null,
          whatsappNumber: editPhone.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Gagal menyimpan perubahan.", "error");
        return;
      }
      setEditingGuest(null);
      toast("Data tamu diperbarui.", "success");
      loadGuests();
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleArchiveGuest(guest: GuestItem) {
    if (!window.confirm(`Hapus/arsipkan "${guest.fullName}" dari daftar tamu aktif? Riwayat RSVP tetap aman.`)) {
      return;
    }
    const res = await fetch(`/api/guests/${guest.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast("Gagal mengarsipkan tamu.", "error");
      return;
    }
    setSelectedIds((prev) => prev.filter((id) => id !== guest.id));
    toast("Tamu diarsipkan.", "success");
    loadGuests();
    refreshEvents();
  }

  const allSelected = guests.length > 0 && guests.every((g) => selectedIds.includes(g.id));
  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(guests.map((g) => g.id));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const selectedGuests = guests.filter((g) => selectedIds.includes(g.id));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.guests}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Template aktif: <strong className="text-teal-700">{activeTemplateName}</strong> ·{" "}
            <Link href={`/events/${eventId}/messages`} className="font-semibold text-teal-600 hover:underline">
              Ubah pesan
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePickContacts}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
            title="Pilih kontak dari HP (Chrome Android)"
          >
            <BookUser className="h-4 w-4 text-teal-600" />
            Pilih Kontak
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-600" />
            Import CSV/XLSX/VCF
          </button>
          <button
            type="button"
            disabled={selectedGuests.length === 0}
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 sm:text-sm"
          >
            <Send className="h-4 w-4" />
            Antrean WA ({selectedGuests.length})
          </button>
        </div>
      </div>

      {/* Quick Add Guest Form (Levigo-style fast entry) */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border border-teal-100 bg-white p-4 shadow-xs"
      >
        <div className="mb-2.5 flex items-center justify-between">
          <div className="text-xs font-bold uppercase tracking-wide text-teal-700">Tambah Tamu Cepat</div>
          <div className="text-[11px] text-slate-400">No. WhatsApp opsional — bisa salin pesan jika kosong</div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama Lengkap / Grup (cth. Bapak Ahmad & Keluarga) *"
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 sm:col-span-5"
          />
          <input
            type="text"
            value={newLocation}
            onChange={(e) => setNewLocation(e.target.value)}
            placeholder="Kota / Lokasi (opsional)"
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 sm:col-span-3"
          />
          <div className="relative sm:col-span-2">
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="0812... (opsional)"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-3.5 pr-9 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
            <button
              type="button"
              onClick={handlePickContacts}
              title="Pilih dari Kontak HP (Chrome Android)"
              aria-label="Pilih dari Kontak"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-teal-600 hover:bg-teal-50"
            >
              <BookUser className="h-4 w-4" />
            </button>
          </div>
          <button
            type="submit"
            disabled={adding || !newName.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 sm:col-span-2"
          >
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Tambah
          </button>
        </div>
      </form>

      {/* Honest WA disclaimer */}
      <div className="rounded-xl border border-teal-100 bg-teal-50/70 px-3.5 py-2 text-xs text-teal-900">
        {dict.wa.disclaimer}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, kota, atau WA..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter tamu"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-teal-500"
        >
          <option value="ALL">Semua Tamu ({pagination.total})</option>
          <option value="WA_NOT_OPENED">Belum Dibuka WA</option>
          <option value="WA_OPENED">Sudah Dibuka WA</option>
          <option value="NO_PHONE">Tanpa Nomor WA</option>
        </select>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Pilih semua tamu"
                    className="rounded border-slate-300 text-teal-600"
                  />
                </th>
                <th className="px-3 py-3">Nama Tamu</th>
                <th className="px-3 py-3">WhatsApp</th>
                <th className="px-3 py-3">Lokasi</th>
                <th className="px-3 py-3">Status Share & RSVP</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-400">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-teal-600" />
                    {dict.common.loading}
                  </td>
                </tr>
              ) : guests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-400">
                    Belum ada tamu sesuai filter. Tambahkan tamu di atas atau import file CSV/XLSX.
                  </td>
                </tr>
              ) : (
                guests.map((g) => (
                  <tr key={g.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(g.id)}
                        onChange={() => toggleOne(g.id)}
                        aria-label={`Pilih ${g.fullName}`}
                        className="rounded border-slate-300 text-teal-600"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{g.fullName}</div>
                      {g.notes && <div className="text-[11px] text-slate-400">{g.notes}</div>}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      {g.whatsappNumber ? (
                        <span className="font-mono">{formatWhatsAppDisplay(g.whatsappNumber)}</span>
                      ) : (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Kosong
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">{g.location || "-"}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {g.waOpenedAt ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                            <Check className="h-3 w-3" /> {dict.wa.openedLabel}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            {dict.wa.notOpenedLabel}
                          </span>
                        )}
                        {g.rsvp && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              g.rsvp.response === "ATTENDING"
                                ? "bg-emerald-50 text-emerald-700"
                                : g.rsvp.response === "MAYBE"
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {g.rsvp.response === "ATTENDING"
                              ? dict.rsvp.attending
                              : g.rsvp.response === "MAYBE"
                                ? dict.rsvp.maybe
                                : dict.rsvp.notAttending}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleShareWhatsApp(g)}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                          title="Buka WhatsApp dengan pesan personal"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WA
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(g, "COPY_MESSAGE")}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title={dict.common.copyMessage}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(g, "COPY_LINK")}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title={dict.common.copyLink}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(g)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title={dict.common.edit}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveGuest(g)}
                          className="rounded-lg border border-slate-200 p-1.5 text-red-500 hover:bg-red-50"
                          title={dict.common.archive}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Compact Card List */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
            {dict.common.loading}
          </div>
        ) : guests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
            Belum ada tamu.
          </div>
        ) : (
          guests.map((g) => (
            <div key={g.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{g.fullName}</div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {g.location || "Tanpa kota"} · {g.whatsappNumber ? formatWhatsAppDisplay(g.whatsappNumber) : "Tanpa nomor WA"}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(g.id)}
                  onChange={() => toggleOne(g.id)}
                  className="mt-1 rounded border-slate-300 text-teal-600"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    g.waOpenedAt ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {g.waOpenedAt ? dict.wa.openedLabel : dict.wa.notOpenedLabel}
                </span>
                {g.rsvp && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {g.rsvp.response}
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleShareWhatsApp(g)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 py-2 text-xs font-semibold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> {dict.wa.buttonLabel}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(g, "COPY_MESSAGE")}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                  title="Salin Pesan"
                >
                  <MessageSquareText className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(g, "COPY_LINK")}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                  title="Salin Link"
                >
                  <Link2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleArchiveGuest(g)}
                  className="rounded-xl border border-slate-200 p-2 text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total} tamu)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Import Modal */}
      <ImportGuestsModal
        eventId={eventId}
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={async () => {
          await loadGuests();
          await refreshEvents();
        }}
      />

      {/* Sequential Bulk Share Drawer */}
      <BulkShareDrawer
        guests={selectedGuests}
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onShared={() => {
          loadGuests();
          refreshEvents();
        }}
      />

      {/* Missing phone fallback modal */}
      {missingPhoneGuest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMissingPhoneGuest(null)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{dict.wa.missingPhoneTitle}</h3>
                <p className="mt-1 text-xs text-slate-500">{missingPhoneGuest.fullName}</p>
              </div>
              <button type="button" onClick={() => setMissingPhoneGuest(null)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">{dict.wa.missingPhoneDesc}</p>

            <form onSubmit={handleSaveQuickPhoneAndOpen} className="mt-4 space-y-3">
              <input
                type="text"
                placeholder="cth. 081234567890"
                value={quickPhoneInput}
                onChange={(e) => setQuickPhoneInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={!quickPhoneInput.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <MessageCircle className="h-4 w-4" />
                {dict.wa.saveAndOpen}
              </button>
            </form>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => handleCopy(missingPhoneGuest, "COPY_MESSAGE")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" /> {dict.common.copyMessage}
              </button>
              <button
                type="button"
                onClick={() => handleCopy(missingPhoneGuest, "COPY_LINK")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Link2 className="h-3.5 w-3.5" /> {dict.common.copyLink}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit guest modal */}
      {editingGuest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setEditingGuest(null)} />
          <form onSubmit={handleSaveEdit} className="relative z-10 w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Data Tamu</h3>
              <button type="button" onClick={() => setEditingGuest(null)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kota / Lokasi</label>
              <input
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor WhatsApp</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="Kosongkan jika belum ada"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingGuest(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {dict.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
