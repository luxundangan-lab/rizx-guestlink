import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

const publishSchema = z.object({
  status: z.enum(["PUBLISHED", "DRAFT", "ARCHIVED"]).default("PUBLISHED"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = publishSchema.parse(body);

    if (parsed.status === "ARCHIVED" && auth.session.user.role !== "OWNER") {
      return NextResponse.json(
        { error: "Akses ditolak. Hanya Owner yang dapat mengarsipkan acara." },
        { status: 403 },
      );
    }

    const existing = await prisma.event.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Acara tidak ditemukan." }, { status: 404 });
    }

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: {
        status: parsed.status,
        publishedAt: parsed.status === "PUBLISHED" ? new Date() : existing.publishedAt,
      },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: parsed.status === "PUBLISHED" ? "EVENT_PUBLISHED" : `EVENT_${parsed.status}`,
      entityType: "Event",
      entityId: updated.id,
      metadata: { previousStatus: existing.status, newStatus: parsed.status },
    });

    return NextResponse.json({ event: updated });
  } catch (err) {
    return handleApiError(err, "Gagal mengubah status publikasi acara.");
  }
}
