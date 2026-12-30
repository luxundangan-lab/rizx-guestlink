import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth, requireOwner } from "@/lib/auth";
import { isValidHttpUrl } from "@/lib/template";
import { handleApiError } from "@/lib/http";

const updateEventSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  hostNames: z.string().trim().min(2).max(160).optional(),
  categoryIcon: z.enum(["heart", "calendar", "users", "gift", "sparkles", "mail"]).optional(),
  eventDate: z.string().trim().max(20).optional().nullable(),
  startTime: z.string().trim().max(10).optional().nullable(),
  endTime: z.string().trim().max(10).optional().nullable(),
  venueName: z.string().trim().max(160).optional().nullable(),
  venueAddress: z.string().trim().max(300).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  coverImageUrl: z.string().trim().max(500).optional().nullable(),
  linkMode: z.enum(["EXTERNAL_URL", "BUILTIN_GUESTBOOK"]).optional(),
  externalBaseUrl: z.string().trim().max(500).optional().nullable(),
  externalGuestParam: z.string().trim().max(32).optional(),
  rsvpEnabled: z.boolean().optional(),
  guestbookEnabled: z.boolean().optional(),
});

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
      include: {
        templates: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const guests = await prisma.guest.findMany({
      where: { eventId: event.id, status: "ACTIVE" },
      select: {
        id: true,
        whatsappNumber: true,
        rsvp: { select: { response: true } },
        shareEvents: {
          where: { channel: "WHATSAPP", outcome: "OPENED" },
          select: { id: true },
          take: 1,
        },
      },
    });

    const wishesCount = await prisma.guestbookMessage.count({
      where: { eventId: event.id, moderationStatus: { not: "HIDDEN" } },
    });

    const totalGuests = guests.length;
    const waOpenedCount = guests.filter((g) => g.shareEvents.length > 0).length;
    const withPhoneCount = guests.filter((g) => Boolean(g.whatsappNumber)).length;
    const rsvpAttending = guests.filter((g) => g.rsvp?.response === "ATTENDING").length;
    const rsvpNotAttending = guests.filter((g) => g.rsvp?.response === "NOT_ATTENDING").length;
    const rsvpMaybe = guests.filter((g) => g.rsvp?.response === "MAYBE").length;

    return NextResponse.json({
      event,
      metrics: {
        totalGuests,
        withPhoneCount,
        waOpenedCount,
        rsvpAttending,
        rsvpNotAttending,
        rsvpMaybe,
        rsvpPending: Math.max(0, totalGuests - rsvpAttending - rsvpNotAttending - rsvpMaybe),
        wishesCount,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat detail acara.");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateEventSchema.parse(body);

    if (parsed.externalBaseUrl && !isValidHttpUrl(parsed.externalBaseUrl)) {
      return NextResponse.json(
        { error: "URL undangan eksternal harus diawali http:// atau https://." },
        { status: 400 },
      );
    }
    if (parsed.coverImageUrl && !isValidHttpUrl(parsed.coverImageUrl)) {
      return NextResponse.json({ error: "URL gambar cover tidak valid." }, { status: 400 });
    }

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: {
        ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        ...(parsed.hostNames !== undefined ? { hostNames: parsed.hostNames } : {}),
        ...(parsed.categoryIcon !== undefined ? { categoryIcon: parsed.categoryIcon } : {}),
        ...(parsed.eventDate !== undefined ? { eventDate: parsed.eventDate || null } : {}),
        ...(parsed.startTime !== undefined ? { startTime: parsed.startTime || null } : {}),
        ...(parsed.endTime !== undefined ? { endTime: parsed.endTime || null } : {}),
        ...(parsed.venueName !== undefined ? { venueName: parsed.venueName || null } : {}),
        ...(parsed.venueAddress !== undefined ? { venueAddress: parsed.venueAddress || null } : {}),
        ...(parsed.description !== undefined ? { description: parsed.description || null } : {}),
        ...(parsed.coverImageUrl !== undefined ? { coverImageUrl: parsed.coverImageUrl || null } : {}),
        ...(parsed.linkMode !== undefined ? { linkMode: parsed.linkMode } : {}),
        ...(parsed.externalBaseUrl !== undefined ? { externalBaseUrl: parsed.externalBaseUrl || null } : {}),
        ...(parsed.externalGuestParam !== undefined
          ? { externalGuestParam: parsed.externalGuestParam.replace(/[^a-zA-Z0-9_-]/g, "") || "to" }
          : {}),
        ...(parsed.rsvpEnabled !== undefined ? { rsvpEnabled: parsed.rsvpEnabled } : {}),
        ...(parsed.guestbookEnabled !== undefined ? { guestbookEnabled: parsed.guestbookEnabled } : {}),
      },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "EVENT_UPDATED",
      entityType: "Event",
      entityId: updated.id,
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui acara.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOwner(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const url = new URL(request.url);
    const permanent = url.searchParams.get("permanent") === "true";

    if (permanent) {
      await prisma.event.delete({ where: { id: existing.id } });

      await logAudit({
        organizationId: auth.session.user.organizationId,
        actorId: auth.session.user.id,
        action: "EVENT_DELETED_PERMANENT",
        entityType: "Event",
        entityId: existing.id,
        metadata: { title: existing.title },
      });

      return NextResponse.json({ deleted: true, id: existing.id });
    }

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: { status: "ARCHIVED" },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "EVENT_ARCHIVED",
      entityType: "Event",
      entityId: updated.id,
      metadata: { title: updated.title },
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    return handleApiError(err, "Gagal mengarsipkan acara.");
  }
}
