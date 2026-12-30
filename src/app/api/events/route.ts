import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth } from "@/lib/auth";
import { DEFAULT_TEMPLATES, isValidHttpUrl, slugifyTitle } from "@/lib/template";
import { handleApiError } from "@/lib/http";
import { generateSecureToken } from "@/lib/crypto";

const createEventSchema = z.object({
  title: z.string().trim().min(2, "Judul acara minimal 2 karakter.").max(140),
  hostNames: z.string().trim().min(2, "Nama penyelenggara/mempelai wajib diisi.").max(160),
  categoryIcon: z.enum(["heart", "calendar", "users", "gift", "sparkles", "mail"]).default("heart"),
  eventDate: z.string().trim().max(20).optional().nullable(),
  startTime: z.string().trim().max(10).optional().nullable(),
  endTime: z.string().trim().max(10).optional().nullable(),
  venueName: z.string().trim().max(160).optional().nullable(),
  venueAddress: z.string().trim().max(300).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  coverImageUrl: z.string().trim().max(500).optional().nullable(),
  publicSlug: z.string().trim().max(80).optional(),
  linkMode: z.enum(["EXTERNAL_URL", "BUILTIN_GUESTBOOK"]).default("EXTERNAL_URL"),
  externalBaseUrl: z.string().trim().max(500).optional().nullable(),
  externalGuestParam: z.string().trim().max(32).default("to"),
  rsvpEnabled: z.boolean().default(true),
  guestbookEnabled: z.boolean().default(true),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim();
    const status = (url.searchParams.get("status") || "ALL").toUpperCase();

    const events = await prisma.event.findMany({
      where: {
        organizationId: auth.session.user.organizationId,
        ...(status !== "ALL" && ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(status) ? { status } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search } },
                { hostNames: { contains: search } },
                { venueName: { contains: search } },
              ],
            }
          : {}),
      },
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
      orderBy: [{ createdAt: "desc" }],
    });

    const enriched = events.map((ev) => {
      const totalGuests = ev.guests.length;
      const waOpenedCount = ev.guests.filter((g) => g.shareEvents.length > 0).length;
      const rsvpAttending = ev.guests.filter((g) => g.rsvp?.response === "ATTENDING").length;
      const rsvpNotAttending = ev.guests.filter((g) => g.rsvp?.response === "NOT_ATTENDING").length;
      const rsvpMaybe = ev.guests.filter((g) => g.rsvp?.response === "MAYBE").length;
      const wishesCount = ev.messages.length;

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
        linkMode: ev.linkMode,
        externalBaseUrl: ev.externalBaseUrl,
        externalGuestParam: ev.externalGuestParam,
        status: ev.status,
        rsvpEnabled: ev.rsvpEnabled,
        guestbookEnabled: ev.guestbookEnabled,
        publishedAt: ev.publishedAt,
        createdAt: ev.createdAt,
        updatedAt: ev.updatedAt,
        metrics: {
          totalGuests,
          waOpenedCount,
          rsvpAttending,
          rsvpNotAttending,
          rsvpMaybe,
          rsvpPending: Math.max(0, totalGuests - rsvpAttending - rsvpNotAttending - rsvpMaybe),
          wishesCount,
        },
      };
    });

    const recentShares = await prisma.shareEvent.findMany({
      where: {
        guest: { event: { organizationId: auth.session.user.organizationId } },
      },
      include: {
        guest: { select: { fullName: true, event: { select: { id: true, title: true } } } },
        actor: { select: { name: true } },
      },
      orderBy: { initiatedAt: "desc" },
      take: 8,
    });

    const recentRsvps = await prisma.rsvp.findMany({
      where: {
        guest: { event: { organizationId: auth.session.user.organizationId } },
      },
      include: {
        guest: { select: { fullName: true, event: { select: { id: true, title: true } } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 8,
    });

    return NextResponse.json({ events: enriched, recentShares, recentRsvps });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar acara.");
  }
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = createEventSchema.parse(body);

    if (parsed.linkMode === "EXTERNAL_URL" && parsed.externalBaseUrl && !isValidHttpUrl(parsed.externalBaseUrl)) {
      return NextResponse.json(
        { error: "URL undangan eksternal harus diawali http:// atau https://." },
        { status: 400 },
      );
    }

    if (parsed.coverImageUrl && !isValidHttpUrl(parsed.coverImageUrl)) {
      return NextResponse.json({ error: "URL gambar cover tidak valid." }, { status: 400 });
    }

    const baseSlug = slugifyTitle(parsed.publicSlug || parsed.title);
    let publicSlug = baseSlug;
    const existingSlug = await prisma.event.findUnique({ where: { publicSlug } });
    if (existingSlug) {
      publicSlug = `${baseSlug}-${generateSecureToken(3).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    }

    const event = await prisma.event.create({
      data: {
        organizationId: auth.session.user.organizationId,
        title: parsed.title,
        hostNames: parsed.hostNames,
        categoryIcon: parsed.categoryIcon,
        eventDate: parsed.eventDate || null,
        startTime: parsed.startTime || null,
        endTime: parsed.endTime || null,
        venueName: parsed.venueName || null,
        venueAddress: parsed.venueAddress || null,
        description: parsed.description || null,
        coverImageUrl: parsed.coverImageUrl || null,
        publicSlug,
        linkMode: parsed.linkMode,
        externalBaseUrl: parsed.linkMode === "EXTERNAL_URL" ? parsed.externalBaseUrl || null : null,
        externalGuestParam: (parsed.externalGuestParam || "to").replace(/[^a-zA-Z0-9_-]/g, "") || "to",
        status: "DRAFT",
        rsvpEnabled: parsed.rsvpEnabled,
        guestbookEnabled: parsed.guestbookEnabled,
        templates: {
          create: DEFAULT_TEMPLATES.map((tpl) => ({
            name: tpl.name,
            body: tpl.body,
            isDefault: tpl.isDefault,
            isActive: tpl.isDefault,
          })),
        },
      },
      include: { templates: true },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "EVENT_CREATED",
      entityType: "Event",
      entityId: event.id,
      metadata: { title: event.title, linkMode: event.linkMode },
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "Gagal membuat acara.");
  }
}
