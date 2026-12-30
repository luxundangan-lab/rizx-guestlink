"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquareHeart,
  Send,
} from "lucide-react";
import { getDictionary } from "@/lib/i18n";

interface PublicPayload {
  event: {
    title: string;
    hostNames: string;
    eventDate: string | null;
    startTime: string | null;
    endTime: string | null;
    venueName: string | null;
    venueAddress: string | null;
    description: string | null;
    rsvpEnabled: boolean;
    guestbookEnabled: boolean;
    externalBaseUrl: string | null;
  };
  guest: {
    fullName: string;
    location: string | null;
    rsvp: { response: "ATTENDING" | "NOT_ATTENDING" | "MAYBE"; updatedAt: string } | null;
  };
  messages: Array<{
    id: string;
    displayName: string;
    message: string;
    createdAt: string;
  }>;
}

export default function PublicInvitationPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const dict = getDictionary("id");

  const [data, setData] = useState<PublicPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [response, setResponse] = useState<"ATTENDING" | "NOT_ATTENDING" | "MAYBE" | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [wishText, setWishText] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/public/invitations/${encodeURIComponent(token)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || dict.publicPage.invalidDesc);
        return;
      }
      setData(json);
      setDisplayName(json.guest.fullName);
      if (json.guest.rsvp?.response) {
        setResponse(json.guest.rsvp.response);
      }
    } catch {
      setErrorMsg("Gagal memuat halaman undangan.");
    } finally {
      setLoading(false);
    }
  }, [token, dict.publicPage.invalidDesc]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      if (data.event.rsvpEnabled && response) {
        const rsvpRes = await fetch(`/api/public/invitations/${encodeURIComponent(token)}/rsvp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ response, website: honeypot }),
        });
        if (!rsvpRes.ok) {
          const rErr = await rsvpRes.json().catch(() => ({}));
          setSubmitError(rErr.error || "Gagal menyimpan RSVP.");
          setSubmitting(false);
          return;
        }
      }

      if (data.event.guestbookEnabled && wishText.trim().length > 0) {
        const msgRes = await fetch(`/api/public/invitations/${encodeURIComponent(token)}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: displayName.trim() || data.guest.fullName,
            message: wishText.trim(),
            website: honeypot,
          }),
        });
        if (!msgRes.ok) {
          const mErr = await msgRes.json().catch(() => ({}));
          setSubmitError(mErr.error || "Gagal mengirim ucapan.");
          setSubmitting(false);
          return;
        }
        setWishText("");
      }

      setSubmitted(true);
      await load();
    } catch {
      setSubmitError("Terjadi kesalahan jaringan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-teal-50 to-slate-50 p-4 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-teal-600" />
        Memuat undangan...
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">{dict.publicPage.invalidTitle}</h1>
          <p className="mt-2 text-sm text-slate-500">{errorMsg || dict.publicPage.invalidDesc}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-teal-50/70 via-slate-50 to-white px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-xl space-y-5">
        {/* Invitation Hero Card */}
        <div className="overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-lg shadow-teal-900/5">
          <div className="bg-gradient-to-br from-teal-600 to-teal-700 px-6 py-8 text-center text-white">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-100">Undangan Digital</div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{data.event.title}</h1>
            <p className="mt-1 text-sm font-medium text-teal-50">{data.event.hostNames}</p>

            <div className="mx-auto mt-6 max-w-xs rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-xs">
              <div className="text-[11px] uppercase tracking-wider text-teal-100">{dict.publicPage.invitedTo}</div>
              <div className="mt-0.5 text-base font-bold text-white">{data.guest.fullName}</div>
              {data.guest.location && <div className="text-xs text-teal-100">di {data.guest.location}</div>}
            </div>
          </div>

          <div className="space-y-4 p-6">
            <div className="grid grid-cols-1 gap-3 text-sm text-slate-700 sm:grid-cols-2">
              {data.event.eventDate && (
                <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-400">Tanggal</div>
                    <div className="font-semibold text-slate-800">{data.event.eventDate}</div>
                  </div>
                </div>
              )}
              {(data.event.startTime || data.event.endTime) && (
                <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-400">Waktu</div>
                    <div className="font-semibold text-slate-800">
                      {data.event.startTime || ""} {data.event.endTime ? `– ${data.event.endTime}` : ""} WIB
                    </div>
                  </div>
                </div>
              )}
            </div>

            {data.event.venueName && (
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <div>
                  <div className="font-semibold text-slate-900">{data.event.venueName}</div>
                  {data.event.venueAddress && <div className="text-xs text-slate-500">{data.event.venueAddress}</div>}
                </div>
              </div>
            )}

            {data.event.description && (
              <p className="whitespace-pre-line text-center text-sm leading-relaxed text-slate-600">
                {data.event.description}
              </p>
            )}

            {data.event.externalBaseUrl && (
              <div className="text-center">
                <a
                  href={`${data.event.externalBaseUrl}?to=${encodeURIComponent(data.guest.fullName)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Buka Undangan Lengkap
                </a>
              </div>
            )}
          </div>
        </div>

        {/* RSVP & Wishes Form */}
        {(data.event.rsvpEnabled || data.event.guestbookEnabled) && (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            {submitted ? (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h2 className="mt-2 text-lg font-bold text-slate-900">{dict.publicPage.successTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{dict.publicPage.successDesc}</p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {dict.publicPage.editResponse}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Honeypot anti-spam */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                {data.event.rsvpEnabled && (
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{dict.publicPage.rsvpSection}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{dict.publicPage.rsvpPrompt}</p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {(
                        [
                          { val: "ATTENDING", label: dict.rsvp.attending },
                          { val: "MAYBE", label: dict.rsvp.maybe },
                          { val: "NOT_ATTENDING", label: dict.rsvp.notAttending },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setResponse(opt.val)}
                          className={`rounded-xl border py-2.5 text-xs font-semibold transition-all ${
                            response === opt.val
                              ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {data.event.guestbookEnabled && (
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
                      <MessageSquareHeart className="h-4 w-4 text-teal-600" />
                      {dict.publicPage.wishSection}
                    </h2>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        {dict.publicPage.displayNameLabel}
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <textarea
                        rows={3}
                        value={wishText}
                        onChange={(e) => setWishText(e.target.value)}
                        placeholder={dict.publicPage.wishPlaceholder}
                        className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>
                )}

                {submitError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || (!response && !wishText.trim())}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitting ? dict.publicPage.submitting : dict.publicPage.submitBtn}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Public Wishes List */}
        {data.event.guestbookEnabled && (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              {dict.publicPage.wishesListTitle} ({data.messages.length})
            </h2>
            {data.messages.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">{dict.publicPage.noWishes}</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {data.messages.map((m) => (
                  <div key={m.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{m.displayName}</span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(m.createdAt).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{m.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <footer className="pb-4 text-center text-xs text-slate-400">
          Powered by <strong className="text-slate-500">RIZX GUESTLINK</strong>
        </footer>
      </div>
    </div>
  );
}
