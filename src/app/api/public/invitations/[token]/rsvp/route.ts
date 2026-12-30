import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/http";

const rsvpSchema = z.object({
  response: z.enum(["ATTENDING", "NOT_ATTENDING", "MAYBE"]),
  website: z.string().max(100).optional(), // honeypot
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`pub-rsvp:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan. Silakan tunggu sebentar." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
      );
    }

    const { token } = await context.params;
    const body = await request.json();
    const parsed = rsvpSchema.parse(body);

    // Honeypot triggered
    if (parsed.website && parsed.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    const tokenRecord = await prisma.guestInvitationToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { guest: { include: { event: true } } },
    });

    if (
      !tokenRecord ||
      tokenRecord.revokedAt ||
      (tokenRecord.expiresAt && tokenRecord.expiresAt.getTime() <= Date.now()) ||
      tokenRecord.guest.status !== "ACTIVE" ||
      tokenRecord.guest.event.status !== "PUBLISHED"
    ) {
      return NextResponse.json({ error: "Tautan undangan tidak valid atau belum aktif." }, { status: 404 });
    }

    if (!tokenRecord.guest.event.rsvpEnabled) {
      return NextResponse.json({ error: "RSVP sedang dinonaktifkan untuk acara ini." }, { status: 403 });
    }

    const rsvp = await prisma.rsvp.upsert({
      where: { guestId: tokenRecord.guest.id },
      update: { response: parsed.response },
      create: {
        guestId: tokenRecord.guest.id,
        response: parsed.response,
      },
    });

    return NextResponse.json({
      rsvp: {
        response: rsvp.response,
        updatedAt: rsvp.updatedAt,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan konfirmasi kehadiran.");
  }
}
