import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth } from "@/lib/auth";
import { decryptToken, encryptToken, generateSecureToken, sha256 } from "@/lib/crypto";
import { normalizeWhatsAppNumber } from "@/lib/phone";
import { buildBuiltInGuestbookLink, buildGuestInvitationLink, buildWhatsAppUrl, DEFAULT_TEMPLATES, renderInvitationMessage } from "@/lib/template";
import { getAppOrigin, handleApiError } from "@/lib/http";

const addGuestSchema = z.object({
  fullName: z.string().trim().min(1, "Nama tamu wajib diisi.").max(140),
  location: z.string().trim().max(120).optional().nullable(),
  whatsappNumber: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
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
        templates: { orderBy: [{ isActive: "desc" }, { isDefault: "desc" }, { createdAt: "asc" }] },
      },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim();
    const filter = (url.searchParams.get("filter") || "ALL").toUpperCase();
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(10, parseInt(url.searchParams.get("pageSize") || "25", 10) || 25));

    const whereClause = {
      eventId: event.id,
      status: "ACTIVE",
      ...(search
        ? {
            OR: [
              { fullName: { contains: search } },
              { location: { contains: search } },
              { whatsappNumber: { contains: search } },
            ],
          }
        : {}),
      ...(filter === "NO_PHONE" ? { whatsappNumber: null } : {}),
      ...(filter === "WA_OPENED"
        ? { shareEvents: { some: { channel: "WHATSAPP", outcome: "OPENED" } } }
        : {}),
      ...(filter === "WA_NOT_OPENED"
        ? { shareEvents: { none: { channel: "WHATSAPP", outcome: "OPENED" } } }
        : {}),
      ...(filter === "RSVP_ATTENDING" ? { rsvp: { is: { response: "ATTENDING" } } } : {}),
      ...(filter === "RSVP_NOT_ATTENDING" ? { rsvp: { is: { response: "NOT_ATTENDING" } } } : {}),
      ...(filter === "RSVP_MAYBE" ? { rsvp: { is: { response: "MAYBE" } } } : {}),
      ...(filter === "RSVP_PENDING" ? { rsvp: { is: null } } : {}),
    };

    const [total, guests] = await Promise.all([
      prisma.guest.count({ where: whereClause }),
      prisma.guest.findMany({
        where: whereClause,
        include: {
          tokens: {
            where: { revokedAt: null },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          rsvp: true,
          shareEvents: {
            orderBy: { initiatedAt: "desc" },
            take: 3,
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const origin = getAppOrigin(request);
    const activeTemplate = event.templates[0] ?? DEFAULT_TEMPLATES[0];

    const items = guests.map((g) => {
      const tokenRow = g.tokens[0];
      const rawToken = tokenRow ? decryptToken(tokenRow.tokenCiphertext) : null;
      const invitationLink = buildGuestInvitationLink(event, g, rawToken, origin);
      const guestbookLink = buildBuiltInGuestbookLink(rawToken, origin);
      const renderedMessage = renderInvitationMessage(activeTemplate.body, {
        nama: g.fullName,
        kota: g.location,
        link: invitationLink,
      });
      const waOpenedEvent = g.shareEvents.find((se) => se.channel === "WHATSAPP" && se.outcome === "OPENED");

      return {
        id: g.id,
        fullName: g.fullName,
        whatsappNumber: g.whatsappNumber,
        location: g.location,
        notes: g.notes,
        status: g.status,
        invitationLink,
        guestbookLink,
        renderedMessage,
        whatsappUrl: g.whatsappNumber ? buildWhatsAppUrl(g.whatsappNumber, renderedMessage) : null,
        rsvp: g.rsvp ? { response: g.rsvp.response, updatedAt: g.rsvp.updatedAt } : null,
        lastShare: g.shareEvents[0]
          ? {
              channel: g.shareEvents[0].channel,
              outcome: g.shareEvents[0].outcome,
              initiatedAt: g.shareEvents[0].initiatedAt,
            }
          : null,
        waOpenedAt: waOpenedEvent ? waOpenedEvent.initiatedAt : null,
        createdAt: g.createdAt,
      };
    });

    return NextResponse.json({
      guests: items,
      activeTemplate: {
        id: "id" in activeTemplate ? activeTemplate.id : "default",
        name: activeTemplate.name,
        body: activeTemplate.body,
      },
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat daftar tamu.");
  }
}

export async function POST(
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
        templates: { orderBy: [{ isActive: "desc" }, { isDefault: "desc" }], take: 1 },
      },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = addGuestSchema.parse(body);

    const phoneResult = normalizeWhatsAppNumber(parsed.whatsappNumber);
    if (!phoneResult.valid) {
      return NextResponse.json({ error: phoneResult.error || "Nomor WhatsApp tidak valid." }, { status: 400 });
    }

    // Check duplicate warning (never silently drop/delete)
    let duplicateWarning = false;
    if (phoneResult.normalized) {
      const dup = await prisma.guest.findFirst({
        where: { eventId: event.id, whatsappNumber: phoneResult.normalized, status: "ACTIVE" },
      });
      duplicateWarning = Boolean(dup);
    }

    const rawToken = generateSecureToken(24);
    const guest = await prisma.guest.create({
      data: {
        eventId: event.id,
        fullName: parsed.fullName,
        whatsappNumber: phoneResult.normalized,
        location: parsed.location || null,
        notes: parsed.notes || null,
        status: "ACTIVE",
        tokens: {
          create: {
            tokenHash: sha256(rawToken),
            tokenCiphertext: encryptToken(rawToken),
          },
        },
      },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "GUEST_CREATED",
      entityType: "Guest",
      entityId: guest.id,
      metadata: { eventId: event.id, fullName: guest.fullName },
    });

    const origin = getAppOrigin(request);
    const invitationLink = buildGuestInvitationLink(event, guest, rawToken, origin);
    const guestbookLink = buildBuiltInGuestbookLink(rawToken, origin);
    const tplBody = event.templates[0]?.body ?? DEFAULT_TEMPLATES[0].body;
    const renderedMessage = renderInvitationMessage(tplBody, {
      nama: guest.fullName,
      kota: guest.location,
      link: invitationLink,
    });

    return NextResponse.json(
      {
        guest: {
          id: guest.id,
          fullName: guest.fullName,
          whatsappNumber: guest.whatsappNumber,
          location: guest.location,
          notes: guest.notes,
          status: guest.status,
          invitationLink,
          guestbookLink,
          renderedMessage,
          whatsappUrl: guest.whatsappNumber ? buildWhatsAppUrl(guest.whatsappNumber, renderedMessage) : null,
          rsvp: null,
          lastShare: null,
          waOpenedAt: null,
          createdAt: guest.createdAt,
        },
        duplicateWarning,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan tamu.");
  }
}
