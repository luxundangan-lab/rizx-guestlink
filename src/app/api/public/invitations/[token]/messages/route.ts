import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sha256 } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sanitizePlainText } from "@/lib/sanitize";
import { handleApiError } from "@/lib/http";

const messageSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  message: z.string().trim().min(2, "Ucapan minimal 2 karakter.").max(1000, "Ucapan maksimal 1000 karakter."),
  website: z.string().max(100).optional(), // honeypot
});

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`pub-msg:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak ucapan dikirim. Silakan tunggu sebentar." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
      );
    }

    const { token } = await context.params;
    const body = await request.json();
    const parsed = messageSchema.parse(body);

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

    if (!tokenRecord.guest.event.guestbookEnabled) {
      return NextResponse.json({ error: "Buku ucapan sedang dinonaktifkan untuk acara ini." }, { status: 403 });
    }

    const safeName = sanitizePlainText(parsed.displayName || tokenRecord.guest.fullName, 120);
    const safeMessage = sanitizePlainText(parsed.message, 1000);

    if (!safeName || safeMessage.length < 2) {
      return NextResponse.json({ error: "Ucapan tidak valid setelah validasi." }, { status: 400 });
    }

    const created = await prisma.guestbookMessage.create({
      data: {
        eventId: tokenRecord.guest.eventId,
        guestId: tokenRecord.guest.id,
        displayName: safeName,
        message: safeMessage,
        moderationStatus: "VISIBLE",
      },
      select: {
        id: true,
        displayName: true,
        message: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ message: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "Gagal mengirim ucapan.");
  }
}
