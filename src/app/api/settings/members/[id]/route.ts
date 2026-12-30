import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

const updateMemberSchema = z.object({
  role: z.enum(["OWNER", "STAFF"]).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOwner(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateMemberSchema.parse(body);

    const target = await prisma.user.findFirst({
      where: { id, organizationId: auth.session.user.organizationId },
    });
    if (!target) {
      return NextResponse.json({ error: "Anggota tidak ditemukan." }, { status: 404 });
    }

    // Prevent disabling/demoting the last active OWNER
    if (
      target.role === "OWNER" &&
      (parsed.role === "STAFF" || parsed.isActive === false)
    ) {
      const ownerCount = await prisma.user.count({
        where: {
          organizationId: auth.session.user.organizationId,
          role: "OWNER",
          isActive: true,
        },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Tidak dapat menonaktifkan atau menurunkan Owner terakhir." },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(parsed.role !== undefined ? { role: parsed.role } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        locale: true,
        isActive: true,
        createdAt: true,
      },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "MEMBER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      metadata: { role: updated.role, isActive: updated.isActive },
    });

    return NextResponse.json({ member: updated });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui anggota tim.");
  }
}
