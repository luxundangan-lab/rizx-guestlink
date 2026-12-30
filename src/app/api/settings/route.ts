import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireAuth, requireOwner } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const org = await prisma.organization.findUnique({
      where: { id: auth.session.user.organizationId },
    });

    const isOwner = auth.session.user.role === "OWNER";
    const members = isOwner
      ? await prisma.user.findMany({
          where: { organizationId: auth.session.user.organizationId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            locale: true,
            isActive: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        })
      : [];

    const auditLogs = isOwner
      ? await prisma.auditLog.findMany({
          where: { organizationId: auth.session.user.organizationId },
          include: { actor: { select: { name: true, email: true } } },
          orderBy: { createdAt: "desc" },
          take: 40,
        })
      : [];

    return NextResponse.json({
      organization: org,
      members,
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err, "Gagal memuat pengaturan.");
  }
}

const updateOrgSchema = z.object({
  name: z.string().trim().min(2, "Nama organisasi minimal 2 karakter.").max(120),
  defaultLocale: z.enum(["id", "en"]).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireOwner(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = updateOrgSchema.parse(body);

    const updated = await prisma.organization.update({
      where: { id: auth.session.user.organizationId },
      data: {
        name: parsed.name,
        ...(parsed.defaultLocale ? { defaultLocale: parsed.defaultLocale } : {}),
      },
    });

    await logAudit({
      organizationId: auth.session.user.organizationId,
      actorId: auth.session.user.id,
      action: "ORGANIZATION_UPDATED",
      entityType: "Organization",
      entityId: updated.id,
      metadata: { name: updated.name, defaultLocale: updated.defaultLocale },
    });

    return NextResponse.json({ organization: updated });
  } catch (err) {
    return handleApiError(err, "Gagal menyimpan pengaturan organisasi.");
  }
}
