"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Shield, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { Locale } from "@/lib/i18n";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "STAFF";
  isActive: boolean;
  createdAt: string;
}

interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: string | null;
  createdAt: string;
  actor: { name: string; email: string } | null;
}

export default function SettingsPage() {
  const { user, setUser, dict, switchLocale, toast } = useApp();
  const isOwner = user.role === "OWNER";

  const [profileName, setProfileName] = useState(user.name);
  const [orgName, setOrgName] = useState(user.organizationName);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"STAFF" | "OWNER">("STAFF");
  const [addingMember, setAddingMember] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.organization?.name) setOrgName(data.organization.name);
      setMembers(data.members ?? []);
      setAuditLogs(data.auditLogs ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: profileName }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal menyimpan profil.", "error");
      return;
    }
    setUser(data.user);
    toast("Profil tersimpan.", "success");
  }

  async function saveOrganization(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: orgName }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal menyimpan organisasi.", "error");
      return;
    }
    setUser({ ...user, organizationName: data.organization.name });
    toast("Nama organisasi diperbarui.", "success");
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setAddingMember(true);
    try {
      const res = await fetch("/api/settings/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Gagal menambah anggota.", "error");
        return;
      }
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      await loadSettings();
      toast("Anggota tim ditambahkan.", "success");
    } finally {
      setAddingMember(false);
    }
  }

  async function toggleMemberActive(member: TeamMember) {
    const res = await fetch(`/api/settings/members/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !member.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Gagal memperbarui anggota.", "error");
      return;
    }
    await loadSettings();
    toast("Status anggota diperbarui.", "success");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{dict.nav.settings}</h1>
        <p className="mt-1 text-sm text-slate-500">Preferensi akun, bahasa, tim, dan riwayat aktivitas organisasi.</p>
      </div>

      {/* Account & Language */}
      <form onSubmit={saveProfile} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Profil & Bahasa</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nama</label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="text"
              disabled
              value={user.email}
              className="w-full rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Bahasa Dashboard</label>
            <select
              value={user.locale}
              onChange={(e) => switchLocale(e.target.value as Locale)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Simpan Profil
          </button>
        </div>
      </form>

      {isOwner ? (
        <>
          {/* Organization */}
          <form onSubmit={saveOrganization} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">Organisasi (Owner Only)</h2>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Organisasi</label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Simpan Organisasi
              </button>
            </div>
          </form>

          {/* Team Members */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Anggota Tim</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Staff dapat mengelola acara, tamu, template, dan moderasi ucapan. Pengaturan organisasi & arsip hanya Owner.
            </p>

            <form onSubmit={handleAddMember} className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-5">
              <input
                type="text"
                required
                placeholder="Nama"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "STAFF" | "OWNER")}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500"
              >
                <option value="STAFF">Staff</option>
                <option value="OWNER">Owner</option>
              </select>
              <button
                type="submit"
                disabled={addingMember}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                {addingMember ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                Tambah
              </button>
            </form>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Nama</th>
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">{m.name}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{m.email}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            m.role === "OWNER" ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {m.role}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={m.isActive ? "text-emerald-700" : "text-slate-400"}>
                          {m.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {m.id !== user.id && (
                          <button
                            type="button"
                            onClick={() => toggleMemberActive(m)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            {m.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Log */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Riwayat Aktivitas (Audit Log)</h2>
            {loading ? (
              <p className="mt-3 text-xs text-slate-400">{dict.common.loading}</p>
            ) : auditLogs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-teal-800">{log.action}</span>
                      <span className="ml-2 text-slate-500">
                        oleh {log.actor?.name || "System"} · {log.entityType}
                      </span>
                    </div>
                    <div className="shrink-0 text-[10px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString("id-ID")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          Anda masuk sebagai <strong>Staff</strong>. Pengaturan organisasi, manajemen tim, dan audit log hanya tersedia untuk Owner.
        </div>
      )}
    </div>
  );
}
