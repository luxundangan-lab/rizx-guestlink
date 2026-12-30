import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, requireOwner } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { handleApiError } from "@/lib/http";

const createMemberSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100),
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(8, "Password minimal 8 karakter.").max(128),
  role: z.enum(["OWNER", "STAFF"]).default("STAFF"),
});

export async function POST(request: Request) {
  const auth = await requireOwner(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = createMemberSchema.parse(body);
    const email = parsed.email.toLowerCase();

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json({ error: "Email tersebut sudah terdaftar." }, { status: 409 });
    }

    const member = await prisma.user.create({
      data: {
        organizationId: auth.session.user.organizationId,
        name: parsed.name,
        email,
        passwordHash: hashPassword(parsed.password),
        role: parsed.role,
        locale: "id",
        isActive: true,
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
      action: "MEMBER_CREATED",
      entityType: "User",
      entityId: member.id,
      metadata: { email: member.email, role: member.role },
    });

    return NextResponse.json({ member }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "Gagal menambahkan anggota tim.");
  }
}
