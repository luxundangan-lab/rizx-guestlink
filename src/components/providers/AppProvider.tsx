"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getDictionary, type Dictionary, type Locale } from "@/lib/i18n";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ClientUser {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  name: string;
  role: "OWNER" | "STAFF";
  locale: Locale;
}

export interface EventSummary {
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
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  metrics: {
    totalGuests: number;
    waOpenedCount: number;
    rsvpAttending: number;
    rsvpNotAttending: number;
    rsvpMaybe: number;
    rsvpPending: number;
    wishesCount: number;
  };
}

interface ToastItem {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface AppContextValue {
  user: ClientUser;
  setUser: (u: ClientUser) => void;
  locale: Locale;
  dict: Dictionary;
  switchLocale: (next: Locale) => Promise<void>;
  events: EventSummary[];
  refreshEvents: () => Promise<void>;
  activeEventId: string | null;
  setActiveEventId: (id: string | null) => void;
  toast: (message: string, type?: "success" | "error" | "info") => void;
  isOffline: boolean;
  wizardOpen: boolean;
  openWizard: () => void;
  closeWizard: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  initialUser,
  initialEvents,
  children,
}: {
  initialUser: ClientUser;
  initialEvents: EventSummary[];
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<ClientUser>(initialUser);
  const [events, setEvents] = useState<EventSummary[]>(initialEvents);
  const [activeEventId, setActiveEventId] = useState<string | null>(initialEvents[0]?.id ?? null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isOffline, setIsOffline] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const locale: Locale = user.locale === "en" ? "en" : "id";
  const dict = getDictionary(locale);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  const toast = useCallback((message: string, type: "success" | "error" | "info" = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const refreshEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/events", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list = (data.events ?? []) as EventSummary[];
      setEvents(list);
      setActiveEventId((prev) => {
        if (prev && list.some((e) => e.id === prev)) return prev;
        return list[0]?.id ?? null;
      });
    } catch {
      // ignore network error; offline banner covers UX
    }
  }, []);

  const switchLocale = useCallback(
    async (next: Locale) => {
      setUser((prev) => ({ ...prev, locale: next }));
      try {
        const res = await fetch("/api/auth/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale: next }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) setUser(data.user);
        }
      } catch {
        toast("Gagal menyimpan preferensi bahasa.", "error");
      }
    },
    [toast],
  );

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        locale,
        dict,
        switchLocale,
        events,
        refreshEvents,
        activeEventId,
        setActiveEventId,
        toast,
        isOffline,
        wizardOpen,
        openWizard: () => setWizardOpen(true),
        closeWizard: () => setWizardOpen(false),
      }}
    >
      {children}

      {/* Toast stack */}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[90] flex max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg transition-all ${
              item.type === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : item.type === "info"
                  ? "border-teal-200 bg-teal-50 text-teal-900"
                  : "border-emerald-200 bg-white text-slate-800"
            }`}
          >
            {item.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            ) : item.type === "info" ? (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== item.id))}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
