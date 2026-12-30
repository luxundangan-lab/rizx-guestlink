import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const event = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const url = new URL(request.url);
    const statusFilter = (url.searchParams.get("status") || "ALL").toUpperCase();
    const search = (url.searchParams.get("search") || "").trim();

    const guests = await prisma.guest.findMany({
      where: {
        eventId: event.id,
        status: "ACTIVE",
        ...(search
          ? {
              OR: [
                { fullName: { contains: search } },
                { location: { contains: search } },
              ],
            }
          : {}),
      },
      include: {
        rsvp: true,
        messages: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const allActiveGuests = await prisma.guest.findMany({
      where: { eventId: event.id, status: "ACTIVE" },
      include: { rsvp: true },
    });

    const summary = {
      totalGuests: allActiveGuests.length,
      attending: allActiveGuests.filter((g) => g.rsvp?.response === "ATTENDING").length,
      notAttending: allActiveGuests.filter((g) => g.rsvp?.response === "NOT_ATTENDING").length,
      maybe: allActiveGuests.filter((g) => g.rsvp?.response === "MAYBE").length,
      pending: allActiveGuests.filter((g) => !g.rsvp).length,
      wishesTotal: await prisma.guestbookMessage.count({ where: { eventId: event.id } }),
      wishesVisible: await prisma.guestbookMessage.count({
        where: { eventId: event.id, moderationStatus: "VISIBLE" },
      }),
    };

    const messages = await prisma.guestbookMessage.findMany({
      where: {
        eventId: event.id,
        ...(search
          ? {
              OR: [
                { displayName: { contains: search } },
                { message: { contains: search } },
              ],
            }
          : {}),
      },
      include: {
        guest: {
          include: { rsvp: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const filteredRsvps = guests
      .filter((g) => {
        if (statusFilter === "ALL") return true;
        if (statusFilter === "PENDING") return !g.rsvp;
        return g.rsvp?.response === statusFilter;
      })
      .map((g) => ({
        guestId: g.id,
        fullName: g.fullName,
        location: g.location,
        response: g.rsvp?.response ?? "PENDING",
        updatedAt: g.rsvp?.updatedAt ?? null,
        latestMessage: g.messages[0]
          ? {
              id: g.messages[0].id,
              message: g.messages[0].message,
              moderationStatus: g.messages[0].moderationStatus,
              createdAt: g.messages[0].createdAt,
            }
          : null,
      }));

    const formattedMessages = messages
      .filter((m) => {
        if (statusFilter === "ALL") return true;
        if (statusFilter === "PENDING") return !m.guest?.rsvp;
        return m.guest?.rsvp?.response === statusFilter;
      })
      .map((m) => ({
        id: m.id,
        guestId: m.guestId,
        displayName: m.displayName,
        message: m.message,
        moderationStatus: m.moderationStatus,
        rsvpResponse: m.guest?.rsvp?.response ?? "PENDING",
        createdAt: m.createdAt,
      }));

    return NextResponse.json({
      event: { id: event.id, title: event.title, status: event.status },
      summary,
      rsvps: filteredRsvps,
      messages: formattedMessages,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat data RSVP dan ucapan.");
  }
}
