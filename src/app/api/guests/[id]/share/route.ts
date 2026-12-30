import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { buildBuiltInGuestbookLink, buildGuestInvitationLink, buildWhatsAppUrl, DEFAULT_TEMPLATES, renderInvitationMessage } from "@/lib/template";
import { getAppOrigin, handleApiError } from "@/lib/http";

const shareSchema = z.object({
  channel: z.enum(["WHATSAPP", "COPY_LINK", "COPY_MESSAGE"]),
  outcome: z.enum(["OPENED", "COPIED", "FAILED_TO_PREPARE"]).optional(),
  templateId: z.string().optional(),
  note: z.string().max(240).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const guest = await prisma.guest.findFirst({
      where: {
        id,
        status: "ACTIVE",
        event: { organizationId: auth.session.user.organizationId },
      },
      include: {
        event: {
          include: {
            templates: { orderBy: [{ isActive: "desc" }, { isDefault: "desc" }] },
          },
        },
        tokens: {
          where: { revokedAt: null },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!guest) {
      return NextResponse.json({ error: "Tamu tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = shareSchema.parse(body);

    const origin = getAppOrigin(request);
    const rawToken = guest.tokens[0] ? decryptToken(guest.tokens[0].tokenCiphertext) : null;
    const invitationLink = buildGuestInvitationLink(guest.event, guest, rawToken, origin);
    const guestbookLink = buildBuiltInGuestbookLink(rawToken, origin);

    const chosenTemplate =
      (parsed.templateId
        ? guest.event.templates.find((t) => t.id === parsed.templateId)
        : guest.event.templates[0]) ?? DEFAULT_TEMPLATES[0];

    const message = renderInvitationMessage(chosenTemplate.body, {
      nama: guest.fullName,
      kota: guest.location,
      link: invitationLink,
    });

    let outcome = parsed.outcome ?? (parsed.channel === "WHATSAPP" ? "OPENED" : "COPIED");
    let whatsappUrl: string | null = null;

    if (parsed.channel === "WHATSAPP") {
      if (!guest.whatsappNumber) {
        outcome = "FAILED_TO_PREPARE";
      } else {
        whatsappUrl = buildWhatsAppUrl(guest.whatsappNumber, message);
      }
    }

    // Record share action honestly: OPENED/COPIED only, NEVER delivery claim
    const shareEvent = await prisma.shareEvent.create({
      data: {
        guestId: guest.id,
        channel: parsed.channel,
        initiatedBy: auth.session.user.id,
        outcome,
        note: parsed.note ?? null,
      },
    });

    if (parsed.channel === "WHATSAPP" && !guest.whatsappNumber) {
      return NextResponse.json(
        {
          error: "Nomor WhatsApp belum diisi. Gunakan salin pesan/link atau lengkapi nomor.",
          shareEvent,
          message,
          invitationLink,
          guestbookLink,
          whatsappUrl: null,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({
      shareEvent,
      message,
      invitationLink,
      guestbookLink,
      whatsappUrl,
    });
  } catch (err) {
    return handleApiError(err, "Gagal menyiapkan aksi bagikan.");
  }
}
