import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { toCsv } from "@/lib/csv";
import { buildGuestInvitationLink, slugifyTitle } from "@/lib/template";
import { getAppOrigin, handleApiError } from "@/lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") || "guests").toLowerCase();

    const event = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!event) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const origin = getAppOrigin(request);
    const safeSlug = slugifyTitle(event.title);

    if (type === "responses") {
      const messages = await prisma.guestbookMessage.findMany({
        where: { eventId: event.id },
        include: { guest: { include: { rsvp: true } } },
        orderBy: { createdAt: "desc" },
      });

      const guestsWithRsvp = await prisma.guest.findMany({
        where: { eventId: event.id, status: "ACTIVE" },
        include: { rsvp: true, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
        orderBy: { createdAt: "desc" },
      });

      const rows =
        guestsWithRsvp.length > 0
          ? guestsWithRsvp.map((g) => [
              g.fullName,
              g.location || "",
              g.rsvp?.response || "PENDING",
              g.rsvp?.updatedAt ? g.rsvp.updatedAt.toISOString() : "",
              g.messages[0]?.message || "",
              g.messages[0]?.moderationStatus || "",
            ])
          : messages.map((m) => [
              m.displayName,
              "",
              m.guest?.rsvp?.response || "PENDING",
              "",
              m.message,
              m.moderationStatus,
            ]);

      const csv = toCsv(
        ["Nama Tamu", "Lokasi", "Status RSVP", "Waktu RSVP", "Ucapan", "Status Moderasi"],
        rows,
      );

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="rsvp-ucapan-${safeSlug}.csv"`,
        },
      });
    }

    const guests = await prisma.guest.findMany({
      where: { eventId: event.id, status: "ACTIVE" },
      include: {
        tokens: { where: { revokedAt: null }, orderBy: { createdAt: "desc" }, take: 1 },
        shareEvents: { where: { channel: "WHATSAPP", outcome: "OPENED" }, orderBy: { initiatedAt: "desc" }, take: 1 },
        rsvp: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const csv = toCsv(
      ["Nama Lengkap", "WhatsApp", "Lokasi", "Tautan Undangan", "WA Dibuka", "Waktu WA Dibuka", "Status RSVP", "Catatan"],
      guests.map((g) => {
        const rawToken = g.tokens[0] ? decryptToken(g.tokens[0].tokenCiphertext) : null;
        return [
          g.fullName,
          g.whatsappNumber || "",
          g.location || "",
          buildGuestInvitationLink(event, g, rawToken, origin),
          g.shareEvents[0] ? "YA" : "BELUM",
          g.shareEvents[0] ? g.shareEvents[0].initiatedAt.toISOString() : "",
          g.rsvp?.response || "PENDING",
          g.notes || "",
        ];
      }),
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daftar-tamu-${safeSlug}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengekspor data CSV.");
  }
}
