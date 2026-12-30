import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const testDbPath = path.resolve(process.cwd(), "prisma", "test-api.db");

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie") || "";
  const match = setCookie.match(/rizx_session=[^;]+/);
  return match ? match[0] : "";
}

describe("Security, RBAC & End-to-End API Journey", () => {
  let ownerCookie = "";
  let staffCookie = "";
  let eventId = "";
  let guestId = "";
  let rawGuestToken = "";
  let wishId = "";

  let prisma: (typeof import("@/lib/prisma"))["prisma"];
  let sanitizePlainText: (typeof import("@/lib/sanitize"))["sanitizePlainText"];
  let checkRateLimit: (typeof import("@/lib/rate-limit"))["checkRateLimit"];
  let resetRateLimitsForTest: (typeof import("@/lib/rate-limit"))["resetRateLimitsForTest"];

  let loginPost: (typeof import("@/app/api/auth/login/route"))["POST"];
  let meGet: (typeof import("@/app/api/auth/me/route"))["GET"];
  let logoutPost: (typeof import("@/app/api/auth/logout/route"))["POST"];
  let createEventPost: (typeof import("@/app/api/events/route"))["POST"];
  let archiveEventDelete: (typeof import("@/app/api/events/[id]/route"))["DELETE"];
  let publishEventPost: (typeof import("@/app/api/events/[id]/publish/route"))["POST"];
  let addGuestPost: (typeof import("@/app/api/events/[id]/guests/route"))["POST"];
  let shareGuestPost: (typeof import("@/app/api/guests/[id]/share/route"))["POST"];
  let patchGuest: (typeof import("@/app/api/guests/[id]/route"))["PATCH"];
  let publicGet: (typeof import("@/app/api/public/invitations/[token]/route"))["GET"];
  let publicRsvpPost: (typeof import("@/app/api/public/invitations/[token]/rsvp/route"))["POST"];
  let publicMessagePost: (typeof import("@/app/api/public/invitations/[token]/messages/route"))["POST"];
  let moderateMessagePatch: (typeof import("@/app/api/messages/[id]/route"))["PATCH"];
  let deleteMessageDelete: (typeof import("@/app/api/messages/[id]/route"))["DELETE"];
  let exportGet: (typeof import("@/app/api/events/[id]/export/route"))["GET"];
  let settingsPatch: (typeof import("@/app/api/settings/route"))["PATCH"];

  before(async () => {
    // Configure isolated SQLite DB before dynamically importing Prisma/routes
    process.env.DATABASE_URL = `file:${testDbPath.replace(/\\/g, "/")}`;
    process.env.APP_SECRET = "test-secret-rizx-guestlink-32-bytes-minimum-key";
    process.env.REQUIRE_AUTH_FOR_TEST = "true";

    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    execSync("npx prisma db push --skip-generate", {
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
      stdio: "pipe",
    });

    ({ prisma } = await import("@/lib/prisma"));
    const { hashPassword } = await import("@/lib/crypto");
    ({ sanitizePlainText } = await import("@/lib/sanitize"));
    ({ checkRateLimit, resetRateLimitsForTest } = await import("@/lib/rate-limit"));

    ({ POST: loginPost } = await import("@/app/api/auth/login/route"));
    ({ GET: meGet } = await import("@/app/api/auth/me/route"));
    ({ POST: logoutPost } = await import("@/app/api/auth/logout/route"));
    ({ POST: createEventPost } = await import("@/app/api/events/route"));
    ({ DELETE: archiveEventDelete } = await import("@/app/api/events/[id]/route"));
    ({ POST: publishEventPost } = await import("@/app/api/events/[id]/publish/route"));
    ({ POST: addGuestPost } = await import("@/app/api/events/[id]/guests/route"));
    ({ POST: shareGuestPost } = await import("@/app/api/guests/[id]/share/route"));
    ({ PATCH: patchGuest } = await import("@/app/api/guests/[id]/route"));
    ({ GET: publicGet } = await import("@/app/api/public/invitations/[token]/route"));
    ({ POST: publicRsvpPost } = await import("@/app/api/public/invitations/[token]/rsvp/route"));
    ({ POST: publicMessagePost } = await import("@/app/api/public/invitations/[token]/messages/route"));
    ({ PATCH: moderateMessagePatch, DELETE: deleteMessageDelete } = await import("@/app/api/messages/[id]/route"));
    ({ GET: exportGet } = await import("@/app/api/events/[id]/export/route"));
    ({ PATCH: settingsPatch } = await import("@/app/api/settings/route"));

    const org = await prisma.organization.create({
      data: { name: "Test Org", defaultLocale: "id" },
    });
    await prisma.user.create({
      data: {
        organizationId: org.id,
        email: "owner@test.local",
        name: "Owner User",
        passwordHash: hashPassword("PassOwner123!"),
        role: "OWNER",
        locale: "id",
        isActive: true,
      },
    });
    await prisma.user.create({
      data: {
        organizationId: org.id,
        email: "staff@test.local",
        name: "Staff User",
        passwordHash: hashPassword("PassStaff123!"),
        role: "STAFF",
        locale: "id",
        isActive: true,
      },
    });
    resetRateLimitsForTest();
  });

  after(async () => {
    await prisma.$disconnect();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    const journal = `${testDbPath}-journal`;
    if (fs.existsSync(journal)) fs.unlinkSync(journal);
  });

  it("blocks unauthenticated private endpoint calls", async () => {
    const res = await meGet(new Request("http://localhost:3000/api/auth/me"));
    assert.equal(res.status, 401);
  });

  it("authenticates owner and staff with HttpOnly session cookie", async () => {
    const badLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@test.local", password: "wrong" }),
      }),
    );
    assert.equal(badLogin.status, 401);

    const ownerLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@test.local", password: "PassOwner123!" }),
      }),
    );
    assert.equal(ownerLogin.status, 200);
    ownerCookie = extractSessionCookie(ownerLogin);
    assert.ok(ownerCookie.includes("rizx_session="));

    const staffLogin = await loginPost(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "staff@test.local", password: "PassStaff123!" }),
      }),
    );
    assert.equal(staffLogin.status, 200);
    staffCookie = extractSessionCookie(staffLogin);
  });

  it("creates draft event, blocks draft from public, then publishes", async () => {
    const createRes = await createEventPost(
      new Request("http://localhost:3000/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          title: "Syukuran Rumah Baru",
          hostNames: "Keluarga Budi",
          linkMode: "BUILTIN_GUESTBOOK",
          venueName: "Jl. Melati 10",
        }),
      }),
    );
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    eventId = created.event.id;
    assert.equal(created.event.status, "DRAFT");
    assert.equal(created.event.templates.length, 3);

    // Add guest with Indonesian phone
    const gRes = await addGuestPost(
      new Request(`http://localhost:3000/api/events/${eventId}/guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({
          fullName: "=Formula & Keluarga",
          location: "Bandung",
          whatsappNumber: "0812-3456-7890",
        }),
      }),
      { params: Promise.resolve({ id: eventId }) },
    );
    assert.equal(gRes.status, 201);
    const gData = await gRes.json();
    guestId = gData.guest.id;
    assert.equal(gData.guest.whatsappNumber, "6281234567890");

    // Extract raw token from generated invitation link
    const invUrl = new URL(gData.guest.invitationLink);
    rawGuestToken = invUrl.pathname.split("/i/")[1];
    assert.ok(rawGuestToken.length > 15);

    // Draft event MUST NOT be publicly accessible
    const draftPublic = await publicGet(
      new Request(`http://localhost:3000/api/public/invitations/${rawGuestToken}`),
      { params: Promise.resolve({ token: rawGuestToken }) },
    );
    assert.equal(draftPublic.status, 404);

    // Publish event
    const pubRes = await publishEventPost(
      new Request(`http://localhost:3000/api/events/${eventId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({ status: "PUBLISHED" }),
      }),
      { params: Promise.resolve({ id: eventId }) },
    );
    assert.equal(pubRes.status, 200);
  });

  it("records WhatsApp share as OPENED (never delivered) and builds wa.me URL", async () => {
    const shareRes = await shareGuestPost(
      new Request(`http://localhost:3000/api/guests/${guestId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: staffCookie },
        body: JSON.stringify({ channel: "WHATSAPP", outcome: "OPENED" }),
      }),
      { params: Promise.resolve({ id: guestId }) },
    );
    assert.equal(shareRes.status, 200);
    const shareData = await shareRes.json();
    assert.equal(shareData.shareEvent.outcome, "OPENED");
    assert.ok(shareData.whatsappUrl.includes("https://wa.me/6281234567890?text="));
  });

  it("handles public RSVP, sanitizes XSS in guestbook wishes, and hides sensitive fields", async () => {
    const pubRes = await publicGet(
      new Request(`http://localhost:3000/api/public/invitations/${rawGuestToken}`),
      { params: Promise.resolve({ token: rawGuestToken }) },
    );
    assert.equal(pubRes.status, 200);
    const pubJson = await pubRes.json();
    assert.equal(pubJson.guest.whatsappNumber, undefined);
    assert.equal(pubJson.event.title, "Syukuran Rumah Baru");

    const rsvpRes = await publicRsvpPost(
      new Request(`http://localhost:3000/api/public/invitations/${rawGuestToken}/rsvp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: "ATTENDING" }),
      }),
      { params: Promise.resolve({ token: rawGuestToken }) },
    );
    assert.equal(rsvpRes.status, 200);
    assert.equal((await rsvpRes.json()).rsvp.response, "ATTENDING");

    // XSS payload should be stripped
    assert.equal(sanitizePlainText("<script>alert(1)</script><b>Selamat!</b>"), "Selamat!");
    const msgRes = await publicMessagePost(
      new Request(`http://localhost:3000/api/public/invitations/${rawGuestToken}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: "Budi",
          message: "<script>alert('xss')</script>Selamat dan berkah selalu!",
        }),
      }),
      { params: Promise.resolve({ token: rawGuestToken }) },
    );
    assert.equal(msgRes.status, 201);
    const msgJson = await msgRes.json();
    wishId = msgJson.message.id;
    assert.ok(!msgJson.message.message.includes("<script>"));
    assert.equal(msgJson.message.message, "Selamat dan berkah selalu!");
  });

  it("enforces RBAC: STAFF blocked from OWNER-only endpoints", async () => {
    const staffOrgPatch = await settingsPatch(
      new Request("http://localhost:3000/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: staffCookie },
        body: JSON.stringify({ name: "Hacked Org" }),
      }),
    );
    assert.equal(staffOrgPatch.status, 403);

    const staffArchiveEvent = await archiveEventDelete(
      new Request(`http://localhost:3000/api/events/${eventId}`, {
        method: "DELETE",
        headers: { cookie: staffCookie },
      }),
      { params: Promise.resolve({ id: eventId }) },
    );
    assert.equal(staffArchiveEvent.status, 403);

    const staffDeleteWish = await deleteMessageDelete(
      new Request(`http://localhost:3000/api/messages/${wishId}`, {
        method: "DELETE",
        headers: { cookie: staffCookie },
      }),
      { params: Promise.resolve({ id: wishId }) },
    );
    assert.equal(staffDeleteWish.status, 403);

    // STAFF CAN moderate (hide/show)
    const staffHide = await moderateMessagePatch(
      new Request(`http://localhost:3000/api/messages/${wishId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: staffCookie },
        body: JSON.stringify({ moderationStatus: "HIDDEN" }),
      }),
      { params: Promise.resolve({ id: wishId }) },
    );
    assert.equal(staffHide.status, 200);
  });

  it("exports formula-injection-safe CSV", async () => {
    const res = await exportGet(
      new Request(`http://localhost:3000/api/events/${eventId}/export?type=guests`, {
        headers: { cookie: staffCookie },
      }),
      { params: Promise.resolve({ id: eventId }) },
    );
    assert.equal(res.status, 200);
    const csv = await res.text();
    assert.ok(csv.includes("'=Formula & Keluarga"));
    assert.ok(csv.includes("ATTENDING"));
  });

  it("revokes old token on rotation and enforces rate limit helper", async () => {
    const rotateRes = await patchGuest(
      new Request(`http://localhost:3000/api/guests/${guestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: ownerCookie },
        body: JSON.stringify({ regenerateToken: true }),
      }),
      { params: Promise.resolve({ id: guestId }) },
    );
    assert.equal(rotateRes.status, 200);

    const oldTokenCheck = await publicGet(
      new Request(`http://localhost:3000/api/public/invitations/${rawGuestToken}`),
      { params: Promise.resolve({ token: rawGuestToken }) },
    );
    assert.equal(oldTokenCheck.status, 404);

    resetRateLimitsForTest();
    assert.equal(checkRateLimit("test-k", 2, 10_000).allowed, true);
    assert.equal(checkRateLimit("test-k", 2, 10_000).allowed, true);
    assert.equal(checkRateLimit("test-k", 2, 10_000).allowed, false);
  });

  it("logs out and invalidates session", async () => {
    const out = await logoutPost(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { cookie: ownerCookie },
      }),
    );
    assert.equal(out.status, 200);

    const afterOut = await meGet(
      new Request("http://localhost:3000/api/auth/me", { headers: { cookie: ownerCookie } }),
    );
    assert.equal(afterOut.status, 401);
  });
});
