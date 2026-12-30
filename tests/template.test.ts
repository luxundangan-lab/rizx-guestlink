import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeTemplate,
  buildGuestInvitationLink,
  buildWhatsAppUrl,
  renderInvitationMessage,
} from "@/lib/template";

describe("Message templates & link personalization", () => {
  it("detects valid and unknown placeholders", () => {
    const ok = analyzeTemplate("Halo {nama} di {kota}, buka {link}");
    assert.deepEqual(ok.unknownPlaceholders, []);
    assert.equal(ok.hasLinkPlaceholder, true);

    const bad = analyzeTemplate("Halo {nama}, {acara} di {kota}");
    assert.deepEqual(bad.unknownPlaceholders, ["acara"]);
    assert.equal(bad.hasLinkPlaceholder, false);
  });

  it("cleans dangling phrases when {kota} is empty", () => {
    const tpl = "Kepada Yth.\n{nama}\ndi {kota}\n\nBuka link: {link}";
    const rendered = renderInvitationMessage(tpl, {
      nama: "Bapak Ahmad & Keluarga",
      kota: "",
      link: "https://example.com/i/abc",
    });
    assert.ok(!rendered.includes("di \n"));
    assert.ok(!rendered.includes("{kota}"));
    assert.ok(rendered.includes("Bapak Ahmad & Keluarga"));
    assert.ok(rendered.includes("https://example.com/i/abc"));
  });

  it("renders inline kota cleanup gracefully", () => {
    const tpl = "Halo {nama} ({kota}), cek {link}";
    assert.equal(
      renderInvitationMessage(tpl, { nama: "Sari", kota: null, link: "https://x.test" }),
      "Halo Sari, cek https://x.test",
    );
  });

  it("builds EXTERNAL_URL links with encoded query parameter", () => {
    const link = buildGuestInvitationLink(
      {
        linkMode: "EXTERNAL_URL",
        externalBaseUrl: "https://undanganlevigo.com/acara-kami",
        externalGuestParam: "to",
      },
      { fullName: "Bapak Ahmad & Keluarga" },
      "raw-token-xyz",
      "http://localhost:3000",
    );
    assert.equal(link, "https://undanganlevigo.com/acara-kami?to=Bapak%20Ahmad%20%26%20Keluarga");
  });

  it("builds BUILTIN_GUESTBOOK links using unguessable token", () => {
    const link = buildGuestInvitationLink(
      {
        linkMode: "BUILTIN_GUESTBOOK",
        externalBaseUrl: null,
        externalGuestParam: "to",
      },
      { fullName: "Rani" },
      "tok_abc123",
      "https://app.rizxguestlink.com",
    );
    assert.equal(link, "https://app.rizxguestlink.com/i/tok_abc123");
  });

  it("encodes wa.me click-to-chat URLs safely", () => {
    const url = buildWhatsAppUrl("6281234567890", "Halo Bapak & Ibu!\nhttps://x.test?a=1");
    assert.equal(
      url,
      "https://wa.me/6281234567890?text=Halo%20Bapak%20%26%20Ibu!%0Ahttps%3A%2F%2Fx.test%3Fa%3D1",
    );
  });
});
