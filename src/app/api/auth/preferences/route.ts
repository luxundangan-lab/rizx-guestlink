import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

const prefSchema = z.object({
  locale: z.enum(["id", "en"]).optional(),
  name: z.string().trim().min(2).max(100).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = prefSchema.parse(body);

    const updated = await prisma.user.update({
      where: { id: auth.session.user.id },
      data: {
        ...(parsed.locale ? { locale: parsed.locale } : {}),
        ...(parsed.name ? { name: parsed.name } : {}),
      },
      include: { organization: true },
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        organizationId: updated.organizationId,
        organizationName: updated.organization.name,
        email: updated.email,
        name: updated.name,
        role: updated.role === "OWNER" ? "OWNER" : "STAFF",
        locale: updated.locale === "en" ? "en" : "id",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal memperbarui preferensi.");
  }
}
