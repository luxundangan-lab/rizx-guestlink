export interface PhoneNormalizeResult {
  valid: boolean;
  normalized: string | null;
  error?: string;
}

/**
 * Normalizes Indonesian & international WhatsApp numbers to E.164 digits (without leading '+').
 * - Empty input is considered valid (normalized = null) because phone is optional for guests.
 * - Indonesian local formats: 0812-3456-7890 -> 6281234567890, 81234567890 -> 6281234567890.
 * - International formats: +65 8123 4567 -> 6581234567, 006581234567 -> 6581234567.
 */
export function normalizeWhatsAppNumber(
  input: string | null | undefined,
  defaultCountryCode = "62",
): PhoneNormalizeResult {
  if (!input || !input.trim()) {
    return { valid: true, normalized: null };
  }

  const trimmed = input.trim();
  // Reject alphabetic characters early
  if (/[a-zA-Z]/.test(trimmed)) {
    return {
      valid: false,
      normalized: null,
      error: "Nomor WhatsApp hanya boleh berisi angka dan tanda +, -, spasi, atau kurung.",
    };
  }

  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");

  if (!digits) {
    return { valid: true, normalized: null };
  }

  if (!hasPlus && digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (!hasPlus && digits.startsWith("0")) {
    // Local national format (default Indonesia 62)
    digits = `${defaultCountryCode}${digits.slice(1)}`;
  } else if (!hasPlus && digits.startsWith("8") && digits.length >= 9 && digits.length <= 13) {
    // Indonesian mobile entered without leading 0 or 62
    digits = `${defaultCountryCode}${digits}`;
  }

  if (digits.length < 9 || digits.length > 15) {
    return {
      valid: false,
      normalized: null,
      error: "Panjang nomor WhatsApp harus antara 9 sampai 15 digit.",
    };
  }

  if (digits.startsWith("0")) {
    return {
      valid: false,
      normalized: null,
      error: "Format kode negara tidak valid.",
    };
  }

  return { valid: true, normalized: digits };
}

export function formatWhatsAppDisplay(normalized: string | null | undefined): string {
  if (!normalized) return "";
  if (normalized.startsWith("62") && normalized.length >= 10) {
    const rest = normalized.slice(2);
    const groups = [rest.slice(0, 3), rest.slice(3, 7), rest.slice(7)].filter(Boolean);
    return `+62 ${groups.join("-")}`;
  }
  return `+${normalized}`;
}
