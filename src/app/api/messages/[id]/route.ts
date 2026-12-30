import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth, requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

const patchMessageSchema = z.object({
  moderationStatus: z.enum(["VISIBLE", "HIDDEN", "PENDING"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const existing = await prisma.guestbookMessage.findFirst({
      where: {
        id,
        event: { organizationId: auth.session.user.organizationId },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Ucapan tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = patchMessageSchema.parse(body);

    const updated = await prisma.guestbookMessage.update({
      where: { id: existing.id },
      data: { moderationStatus: parsed.moderationStatus },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "MESSAGE_MODERATED",
      entityType: "GuestbookMessage",
      entityId: updated.id,
      metadata: { status: updated.moderationStatus },
    });

    return NextResponse.json({ message: updated });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui status moderasi ucapan.");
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
    const existing = await prisma.guestbookMessage.findFirst({
      where: {
        id,
        event: { organizationId: auth.session.user.organizationId },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Ucapan tidak ditemukan." }, { status: 404 });
    }

    await prisma.guestbookMessage.delete({ where: { id: existing.id } });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "MESSAGE_DELETED",
      entityType: "GuestbookMessage",
      entityId: existing.id,
      metadata: { eventId: existing.eventId, displayName: existing.displayName },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err, "Gagal menghapus ucapan.");
  }
}
