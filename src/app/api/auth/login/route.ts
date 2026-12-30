import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/crypto";
import { createSession, setSessionCookie, verifyCsrfOrigin } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid."),
  password: z.string().min(1, "Password wajib diisi."),
});

export async function POST(request: Request) {
  try {
    if (!verifyCsrfOrigin(request)) {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }

    const ip = getClientIp(request);
    const rate = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan login. Silakan coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } },
      );
    }

    const body = await request.json();
    const parsed = loginSchema.parse(body);
    const email = parsed.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (!user || !user.isActive || !verifyPassword(parsed.password, user.passwordHash)) {
      return NextResponse.json({ error: "Email atau password tidak sesuai." }, { status: 401 });
    }

    const { token, expiresAt } = await createSession(user.id);

    const response = NextResponse.json({
      user: {
        id: user.id,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
        email: user.email,
        name: user.name,
        role: user.role === "OWNER" ? "OWNER" : "STAFF",
        locale: user.locale === "en" ? "en" : "id",
      },
    });
    setSessionCookie(response, token, expiresAt);
    return response;
  } catch (err) {
    return handleApiError(err, "Gagal memproses login.");
  }
}
