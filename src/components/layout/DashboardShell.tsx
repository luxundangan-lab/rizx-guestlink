"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  MessagesSquare,
  Plus,
  Settings,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { BrandLogo } from "@/components/ui/EventIcon";
import { CreateEventWizard } from "@/components/events/CreateEventWizard";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    locale,
    dict,
    switchLocale,
    events,
    activeEventId,
    setActiveEventId,
    isOffline,
    openWizard,
    toast,
  } = useApp();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Sync activeEventId with URL if viewing /events/[id]...
  useEffect(() => {
    const match = pathname.match(/^\/events\/([^/]+)/);
    if (match && match[1] && events.some((e) => e.id === match[1])) {
      setActiveEventId(match[1]);
    }
  }, [pathname, events, setActiveEventId]);

  const currentEvent = events.find((e) => e.id === activeEventId) ?? events[0] ?? null;

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      toast("Gagal keluar.", "error");
    }
  }

  function handleSelectEvent(nextId: string) {
    setActiveEventId(nextId);
    if (pathname.startsWith("/events/")) {
      const subMatch = pathname.match(/^\/events\/[^/]+(\/.*)?$/);
      const subPath = subMatch?.[1] || "";
      router.push(`/events/${nextId}${subPath}`);
    }
  }

  const primaryLinks = [
    { href: "/dashboard", label: dict.nav.overview, icon: LayoutDashboard, active: pathname === "/dashboard" },
    { href: "/events", label: dict.nav.events, icon: Megaphone, active: pathname === "/events" },
  ];

  const eventModuleLinks = currentEvent
    ? [
        {
          href: `/events/${currentEvent.id}/guests`,
          label: dict.nav.guests,
          icon: Users,
          active: pathname.endsWith("/guests"),
        },
        {
          href: `/events/${currentEvent.id}/messages`,
          label: dict.nav.messages,
          icon: MessageSquareText,
          active: pathname.endsWith("/messages"),
        },
      ]
    : [];

  const utilityLinks = [
    { href: "/reports", label: dict.nav.reports, icon: FileSpreadsheet, active: pathname === "/reports" },
    { href: "/settings", label: dict.nav.settings, icon: Settings, active: pathname === "/settings" },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
        <Link href="/dashboard" onClick={() => setMobileNavOpen(false)}>
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Dashboard
          </div>
          <div className="space-y-1">
            {primaryLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    item.active
                      ? "bg-teal-600 text-white shadow-sm shadow-teal-600/20"
                      : "text-slate-600 hover:bg-teal-50 hover:text-teal-800"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {currentEvent && (
          <div>
            <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {dict.nav.activeEvent}
            </div>
            <Link
              href={`/events/${currentEvent.id}`}
              onClick={() => setMobileNavOpen(false)}
              className="mb-2 block truncate rounded-lg border border-teal-100 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              {currentEvent.title}
            </Link>
            <div className="space-y-1">
              {eventModuleLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      item.active
                        ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </div>
          <div className="space-y-1">
            {utilityLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    item.active
                      ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Sign out */}
      <div className="border-t border-slate-100 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-4 w-4" />
          <span>{dict.nav.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/80 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Offline Banner */}
        {isOffline && (
          <div className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-medium text-white">
            <WifiOff className="h-3.5 w-3.5" />
            <span>{dict.common.offlineBanner}</span>
          </div>
        )}

        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {events.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="hidden text-xs font-medium text-slate-400 sm:inline">
                  {dict.nav.activeEvent}:
                </span>
                <select
                  value={currentEvent?.id ?? ""}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  aria-label={dict.nav.activeEvent}
                  className="max-w-[190px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 sm:max-w-[260px]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language switcher */}
            <div
              className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => switchLocale("id")}
                className={`rounded-md px-2 py-1 transition-colors ${
                  locale === "id" ? "bg-white text-teal-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => switchLocale("en")}
                className={`rounded-md px-2 py-1 transition-colors ${
                  locale === "en" ? "bg-white text-teal-700 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      {/* Slide-over Create Event Wizard */}
      <CreateEventWizard />
    </div>
  );
}
