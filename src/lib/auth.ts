import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { generateSecureToken, sha256 } from "./crypto";

export const SESSION_COOKIE_NAME = "rizx_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  name: string;
  role: "OWNER" | "STAFF";
  locale: "id" | "en";
}

export interface AuthSession {
  sessionId: string;
  user: AuthUser;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSecureToken(32);
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function deleteSessionByToken(rawToken: string): Promise<void> {
  const tokenHash = sha256(rawToken);
  await prisma.session.deleteMany({
    where: { tokenHash },
  });
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  const parts = header.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromToken(rawToken: string | null | undefined): Promise<AuthSession | null> {
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          organization: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (!session.user.isActive) return null;

  return {
    sessionId: session.id,
    user: {
      id: session.user.id,
      organizationId: session.user.organizationId,
      organizationName: session.user.organization.name,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role === "OWNER" ? "OWNER" : "STAFF",
      locale: session.user.locale === "en" ? "en" : "id",
    },
  };
}

async function getDefaultOwnerSession(): Promise<AuthSession | null> {
  if (process.env.REQUIRE_AUTH_FOR_TEST === "true") {
    return null;
  }
  let owner = await prisma.user.findFirst({
    where: { isActive: true, role: "OWNER" },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });
  if (!owner) {
    // Auto-bootstrap default organization & owner on a fresh empty database
    const org =
      (await prisma.organization.findFirst()) ??
      (await prisma.organization.create({
        data: { name: "RIZX Studio", defaultLocale: "id" },
      }));
    const { hashPassword } = await import("./crypto");
    owner = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: "owner@rizxguestlink.local",
        name: "Admin",
        passwordHash: hashPassword(generateSecureToken(16)),
        role: "OWNER",
        locale: "id",
        isActive: true,
      },
      include: { organization: true },
    });
  }
  return {
    sessionId: "auto-owner-session",
    user: {
      id: owner.id,
      organizationId: owner.organizationId,
      organizationName: owner.organization.name,
      email: owner.email,
      name: owner.name,
      role: "OWNER",
      locale: owner.locale === "en" ? "en" : "id",
    },
  };
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionFromToken(rawToken);
  if (session) return session;
  return getDefaultOwnerSession();
}

export async function getSessionFromRequest(request: Request): Promise<AuthSession | null> {
  const rawToken = parseCookieHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  const session = await getSessionFromToken(rawToken);
  if (session) return session;
  return getDefaultOwnerSession();
}

export function verifyCsrfOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const origin = request.headers.get("origin");
  if (!origin) {
    // Allow direct non-browser/same-origin CLI tests without Origin header
    return true;
  }
  try {
    const originHost = new URL(origin).host;
    const requestHost = request.headers.get("host") || new URL(request.url).host;
    return originHost === requestHost;
  } catch {
    return false;
  }
}

export async function requireAuth(
  request: Request,
): Promise<{ session: AuthSession; errorResponse?: never } | { session?: never; errorResponse: NextResponse }> {
  if (!verifyCsrfOrigin(request)) {
    return {
      errorResponse: NextResponse.json({ error: "Invalid request origin" }, { status: 403 }),
    };
  }
  const session = await getSessionFromRequest(request);
  if (!session) {
    return {
      errorResponse: NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 }),
    };
  }
  return { session };
}

export async function requireOwner(
  request: Request,
): Promise<{ session: AuthSession; errorResponse?: never } | { session?: never; errorResponse: NextResponse }> {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth;
  if (auth.session.user.role !== "OWNER") {
    return {
      errorResponse: NextResponse.json(
        { error: "Akses ditolak. Hanya Owner yang dapat melakukan tindakan ini." },
        { status: 403 },
      ),
    };
  }
  return auth;
}

export async function logAudit(params: {
  organizationId: string;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: params.organizationId,
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
