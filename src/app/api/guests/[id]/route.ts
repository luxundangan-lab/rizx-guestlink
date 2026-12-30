import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth } from "@/lib/auth";
import { encryptToken, generateSecureToken, sha256 } from "@/lib/crypto";
import { normalizeWhatsAppNumber } from "@/lib/phone";
import { handleApiError } from "@/lib/http";

const updateGuestSchema = z.object({
  fullName: z.string().trim().min(1, "Nama tamu wajib diisi.").max(140).optional(),
  location: z.string().trim().max(120).optional().nullable(),
  whatsappNumber: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
  regenerateToken: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.guest.findFirst({
      where: {
        id,
        event: { organizationId: auth.session.user.organizationId },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Tamu tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateGuestSchema.parse(body);

    let normalizedPhone: string | null | undefined = undefined;
    if (parsed.whatsappNumber !== undefined) {
      const phoneResult = normalizeWhatsAppNumber(parsed.whatsappNumber);
      if (!phoneResult.valid) {
        return NextResponse.json({ error: phoneResult.error || "Nomor WhatsApp tidak valid." }, { status: 400 });
      }
      normalizedPhone = phoneResult.normalized;
    }

    const updated = await prisma.guest.update({
      where: { id: existing.id },
      data: {
        ...(parsed.fullName !== undefined ? { fullName: parsed.fullName } : {}),
        ...(parsed.location !== undefined ? { location: parsed.location || null } : {}),
        ...(normalizedPhone !== undefined ? { whatsappNumber: normalizedPhone } : {}),
        ...(parsed.notes !== undefined ? { notes: parsed.notes || null } : {}),
      },
    });

    if (parsed.regenerateToken) {
      const rawToken = generateSecureToken(24);
      await prisma.$transaction([
        prisma.guestInvitationToken.updateMany({
          where: { guestId: existing.id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
        prisma.guestInvitationToken.create({
          data: {
            guestId: existing.id,
            tokenHash: sha256(rawToken),
            tokenCiphertext: encryptToken(rawToken),
          },
        }),
      ]);

      await logAudit({
        organizationId: auth.session.user.organizationId,
        actorId: auth.session.user.id,
        action: "GUEST_TOKEN_ROTATED",
        entityType: "Guest",
        entityId: existing.id,
      });
    }

    return NextResponse.json({ guest: updated });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui data tamu.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.guest.findFirst({
      where: {
        id,
        event: { organizationId: auth.session.user.organizationId },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Tamu tidak ditemukan." }, { status: 404 });
    }

    // Soft-archive to preserve RSVP & guestbook history (PRD Business Rule #11)
    const archived = await prisma.guest.update({
      where: { id: existing.id },
      data: { status: "ARCHIVED" },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "GUEST_ARCHIVED",
      entityType: "Guest",
      entityId: archived.id,
      metadata: { eventId: archived.eventId, fullName: archived.fullName },
    });

    return NextResponse.json({ guest: archived });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus/mengarsipkan tamu.");
  }
}
