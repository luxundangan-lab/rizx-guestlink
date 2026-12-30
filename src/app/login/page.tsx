"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail } from "lucide-react";
import { BrandLogo } from "@/components/ui/EventIcon";
import { getDictionary, type Locale } from "@/lib/i18n";

export default function LoginPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("id");
  const dict = getDictionary(locale);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showDemoHint = process.env.NEXT_PUBLIC_SHOW_DEMO_HINT === "true";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || dict.auth.invalidCreds);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-teal-50/80 via-slate-50 to-slate-100 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo />
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold shadow-xs">
            <button
              type="button"
              onClick={() => setLocale("id")}
              className={`rounded-md px-2 py-1 ${locale === "id" ? "bg-teal-600 text-white" : "text-slate-500"}`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-md px-2 py-1 ${locale === "en" ? "bg-teal-600 text-white" : "text-slate-500"}`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-7 shadow-xl shadow-slate-200/50 sm:p-8">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{dict.auth.loginTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-500">{dict.auth.loginSubtitle}</p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                {dict.auth.email}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@domain.com"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                {dict.auth.password}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-teal-600/20 transition-colors hover:bg-teal-700 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? dict.auth.submitting : dict.auth.submit}
            </button>
          </form>

          {showDemoHint && (
            <div className="mt-6 rounded-2xl border border-teal-100 bg-teal-50/70 p-3.5 text-xs text-slate-700">
              <div className="mb-1.5 font-bold text-teal-900">{dict.auth.demoTitle}</div>
              <div className="space-y-1 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setEmail("owner@rizxguestlink.local");
                    setPassword("Owner123!");
                  }}
                  className="block w-full rounded-lg bg-white/80 px-2.5 py-1.5 text-left hover:bg-white"
                >
                  Owner: owner@rizxguestlink.local / Owner123!
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("staff@rizxguestlink.local");
                    setPassword("Staff123!");
                  }}
                  className="block w-full rounded-lg bg-white/80 px-2.5 py-1.5 text-left hover:bg-white"
                >
                  Staff: staff@rizxguestlink.local / Staff123!
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          RIZX GUESTLINK · Digital Guestbook & WhatsApp Invitation Manager
        </p>
      </div>
    </div>
  );
}
