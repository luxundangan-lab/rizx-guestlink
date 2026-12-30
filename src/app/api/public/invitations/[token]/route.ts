import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`pub-get:${ip}`, 120, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan. Silakan coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
      );
    }

    const { token } = await context.params;
    if (!token || token.length < 10) {
      return NextResponse.json({ error: "Tautan undangan tidak valid." }, { status: 404 });
    }

    const tokenRecord = await prisma.guestInvitationToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        guest: {
          include: {
            rsvp: true,
            event: {
              include: {
                messages: {
                  where: { moderationStatus: "VISIBLE" },
                  select: { id: true, displayName: true, message: true, createdAt: true },
                  orderBy: { createdAt: "desc" },
                  take: 50,
                },
              },
            },
          },
        },
      },
    });

    if (!tokenRecord || tokenRecord.revokedAt) {
      return NextResponse.json({ error: "Tautan undangan tidak ditemukan atau sudah dicabut." }, { status: 404 });
    }
    if (tokenRecord.expiresAt && tokenRecord.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Tautan undangan sudah kedaluwarsa." }, { status: 410 });
    }
    if (tokenRecord.guest.status !== "ACTIVE") {
      return NextResponse.json({ error: "Tautan undangan tidak aktif." }, { status: 404 });
    }

    const ev = tokenRecord.guest.event;
    if (ev.status !== "PUBLISHED") {
      return NextResponse.json({ error: "Acara belum dipublikasikan." }, { status: 404 });
    }

    // Return ONLY safe public fields (no whatsappNumber, no org ids, no other guests)
    return NextResponse.json({
      event: {
        title: ev.title,
        hostNames: ev.hostNames,
        eventDate: ev.eventDate,
        startTime: ev.startTime,
        endTime: ev.endTime,
        venueName: ev.venueName,
        venueAddress: ev.venueAddress,
        description: ev.description,
        rsvpEnabled: ev.rsvpEnabled,
        guestbookEnabled: ev.guestbookEnabled,
        externalBaseUrl: ev.linkMode === "EXTERNAL_URL" ? ev.externalBaseUrl : null,
      },
      guest: {
        fullName: tokenRecord.guest.fullName,
        location: tokenRecord.guest.location,
        rsvp: tokenRecord.guest.rsvp
          ? {
              response: tokenRecord.guest.rsvp.response,
              updatedAt: tokenRecord.guest.rsvp.updatedAt,
            }
          : null,
      },
      messages: ev.guestbookEnabled ? ev.messages : [],
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat undangan.");
  }
}
