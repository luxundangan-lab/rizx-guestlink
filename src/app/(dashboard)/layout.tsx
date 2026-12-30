import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppProvider, type EventSummary } from "@/components/providers/AppProvider";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const events = await prisma.event.findMany({
    where: { organizationId: session.user.organizationId },
    include: {
      guests: {
        where: { status: "ACTIVE" },
        select: {
          id: true,
          rsvp: { select: { response: true } },
          shareEvents: {
            where: { channel: "WHATSAPP", outcome: "OPENED" },
            select: { id: true },
            take: 1,
          },
        },
      },
      messages: {
        where: { moderationStatus: { not: "HIDDEN" } },
        select: { id: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const initialEvents: EventSummary[] = events.map((ev) => {
    const totalGuests = ev.guests.length;
    const waOpenedCount = ev.guests.filter((g) => g.shareEvents.length > 0).length;
    const rsvpAttending = ev.guests.filter((g) => g.rsvp?.response === "ATTENDING").length;
    const rsvpNotAttending = ev.guests.filter((g) => g.rsvp?.response === "NOT_ATTENDING").length;
    const rsvpMaybe = ev.guests.filter((g) => g.rsvp?.response === "MAYBE").length;
    return {
      id: ev.id,
      title: ev.title,
      hostNames: ev.hostNames,
      categoryIcon: ev.categoryIcon,
      eventDate: ev.eventDate,
      startTime: ev.startTime,
      endTime: ev.endTime,
      venueName: ev.venueName,
      venueAddress: ev.venueAddress,
      description: ev.description,
      publicSlug: ev.publicSlug,
      linkMode: ev.linkMode === "BUILTIN_GUESTBOOK" ? "BUILTIN_GUESTBOOK" : "EXTERNAL_URL",
      externalBaseUrl: ev.externalBaseUrl,
      externalGuestParam: ev.externalGuestParam,
      status: ev.status === "PUBLISHED" ? "PUBLISHED" : ev.status === "ARCHIVED" ? "ARCHIVED" : "DRAFT",
      rsvpEnabled: ev.rsvpEnabled,
      guestbookEnabled: ev.guestbookEnabled,
      publishedAt: ev.publishedAt ? ev.publishedAt.toISOString() : null,
      createdAt: ev.createdAt.toISOString(),
      updatedAt: ev.updatedAt.toISOString(),
      metrics: {
        totalGuests,
        waOpenedCount,
        rsvpAttending,
        rsvpNotAttending,
        rsvpMaybe,
        rsvpPending: Math.max(0, totalGuests - rsvpAttending - rsvpNotAttending - rsvpMaybe),
        wishesCount: ev.messages.length,
      },
    };
  });

  return (
    <AppProvider initialUser={session.user} initialEvents={initialEvents}>
      <DashboardShell>{children}</DashboardShell>
    </AppProvider>
  );
}
