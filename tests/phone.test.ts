import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatWhatsAppDisplay, normalizeWhatsAppNumber } from "@/lib/phone";

describe("WhatsApp phone normalization", () => {
  it("accepts empty input as valid optional phone", () => {
    assert.deepEqual(normalizeWhatsAppNumber(""), { valid: true, normalized: null });
    assert.deepEqual(normalizeWhatsAppNumber("   "), { valid: true, normalized: null });
    assert.deepEqual(normalizeWhatsAppNumber(null), { valid: true, normalized: null });
  });

  it("normalizes Indonesian local formats to 62...", () => {
    assert.deepEqual(normalizeWhatsAppNumber("0812-3456-7890"), {
      valid: true,
      normalized: "6281234567890",
    });
    assert.deepEqual(normalizeWhatsAppNumber("0813 9876 5432"), {
      valid: true,
      normalized: "6281398765432",
    });
    assert.deepEqual(normalizeWhatsAppNumber("81234567890"), {
      valid: true,
      normalized: "6281234567890",
    });
    assert.deepEqual(normalizeWhatsAppNumber("+62 812 3456 7890"), {
      valid: true,
      normalized: "6281234567890",
    });
  });

  it("preserves international E.164 numbers", () => {
    assert.deepEqual(normalizeWhatsAppNumber("+65 8123 4567"), {
      valid: true,
      normalized: "6581234567",
    });
    assert.deepEqual(normalizeWhatsAppNumber("0060123456789"), {
      valid: true,
      normalized: "60123456789",
    });
  });

  it("rejects invalid inputs", () => {
    assert.equal(normalizeWhatsAppNumber("abc12345678").valid, false);
    assert.equal(normalizeWhatsAppNumber("12345").valid, false);
    assert.equal(normalizeWhatsAppNumber("6281234567890123456").valid, false);
  });

  it("formats Indonesian numbers nicely for display", () => {
    assert.equal(formatWhatsAppDisplay("6281234567890"), "+62 812-3456-7890");
    assert.equal(formatWhatsAppDisplay("6581234567"), "+6581234567");
  });
});
