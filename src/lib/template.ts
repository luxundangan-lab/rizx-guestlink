export const SUPPORTED_PLACEHOLDERS = ["link", "nama", "kota"] as const;
export type SupportedPlaceholder = (typeof SUPPORTED_PLACEHOLDERS)[number];

export interface DefaultTemplatePreset {
  name: string;
  body: string;
  isDefault: boolean;
}

export const DEFAULT_TEMPLATES: DefaultTemplatePreset[] = [
  {
    name: "Default",
    isDefault: true,
    body: [
      "Tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i *{nama}* untuk menghadiri acara tasyakuran akikah putra kami.",
      "",
      "*Berikut link undangan digital kami:*",
      "",
      "{link}",
      "",
      "Untuk informasi lengkap mengenai acara, waktu, dan lokasi, silakan kunjungi tautan undangan tersebut.",
      "",
      "Merupakan suatu kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir serta memberikan doa restu untuk putra kami.",
      "",
      "*Mohon maaf, undangan ini hanya dapat kami bagikan melalui pesan digital.*",
      "",
      "Kami berharap Bapak/Ibu/Saudara/i senantiasa menjaga kesehatan dan berkenan hadir sesuai waktu yang telah ditentukan.",
      "",
      "Terima kasih atas perhatian dan doa restunya. 🙏",
    ].join("\n"),
  },
  {
    name: "Muslim 1",
    isDefault: false,
    body: [
      "Assalamu'alaikum Warahmatullahi Wabarakatuh",
      "",
      "Kepada Yth.",
      "Bapak/Ibu/Saudara/i {nama}",
      "di {kota}",
      "",
      "Dengan memohon rahmat dan ridho Allah SWT, perkenankan kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara kami.",
      "",
      "Informasi lengkap undangan dapat dibuka melalui tautan berikut:",
      "{link}",
      "",
      "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu.",
      "",
      "Wassalamu'alaikum Warahmatullahi Wabarakatuh",
    ].join("\n"),
  },
  {
    name: "Muslim 2",
    isDefault: false,
    body: [
      "Bismillahirrahmanirrahim",
      "Assalamu'alaikum Wr. Wb.",
      "",
      "Yth. {nama}",
      "di {kota}",
      "",
      "Kami bermaksud mengundang Bapak/Ibu/Saudara/i untuk hadir dalam acara spesial kami. Silakan buka undangan personal melalui link berikut:",
      "",
      "{link}",
      "",
      "Atas kehadiran dan doa restunya, kami ucapkan terima kasih.",
      "",
      "Wassalamu'alaikum Wr. Wb.",
    ].join("\n"),
  },
];

export interface TemplateAnalysis {
  usedPlaceholders: string[];
  unknownPlaceholders: string[];
  hasLinkPlaceholder: boolean;
}

export function analyzeTemplate(body: string): TemplateAnalysis {
  const regex = /\{([^{}]+)\}/g;
  const used = new Set<string>();
  const unknown = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = regex.exec(body)) !== null) {
    const token = match[1].trim();
    used.add(token);
    if (!SUPPORTED_PLACEHOLDERS.includes(token as SupportedPlaceholder)) {
      unknown.add(token);
    }
  }

  return {
    usedPlaceholders: Array.from(used),
    unknownPlaceholders: Array.from(unknown),
    hasLinkPlaceholder: used.has("link"),
  };
}

export function renderInvitationMessage(
  templateBody: string,
  data: { nama: string; kota?: string | null; link: string },
): string {
  const cleanName = data.nama.trim();
  const cleanCity = (data.kota ?? "").trim();
  const cleanLink = data.link.trim();

  let output = templateBody;

  if (!cleanCity) {
    // Clean common Indonesian/English location phrases cleanly when kota is empty
    output = output
      .replace(/^[ \t]*(?:di|at|from|dari)[ \t]*\{kota\}[ \t]*\r?\n?/gim, "")
      .replace(/[ \t]*(?:di|at|from|dari)[ \t]*\{kota\}/gi, "")
      .replace(/[ \t]*,[ \t]*\{kota\}/g, "")
      .replace(/[ \t]*\(\s*\{kota\}\s*\)/g, "")
      .replace(/\{kota\}/g, "");
  } else {
    output = output.replace(/\{kota\}/g, cleanCity);
  }

  output = output.replace(/\{nama\}/g, cleanName).replace(/\{link\}/g, cleanLink);

  // Normalize excessive blank lines (max 1 blank line = 2 newlines)
  output = output.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

  return output;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function buildGuestInvitationLink(
  event: {
    linkMode: string;
    externalBaseUrl: string | null;
    externalGuestParam: string;
  },
  guest: { fullName: string; location?: string | null },
  rawToken: string | null,
  appOrigin: string,
): string {
  const baseOrigin = appOrigin.replace(/\/+$/, "");

  if (event.linkMode === "EXTERNAL_URL" && event.externalBaseUrl && isValidHttpUrl(event.externalBaseUrl)) {
    const url = new URL(event.externalBaseUrl.trim());
    const paramKey = (event.externalGuestParam || "to").trim().replace(/[^a-zA-Z0-9_-]/g, "") || "to";
    url.searchParams.delete(paramKey);
    const baseStr = url.toString();
    const sep = baseStr.includes("?") ? "&" : "?";
    return `${baseStr}${sep}${encodeURIComponent(paramKey)}=${encodeURIComponent(guest.fullName.trim())}`;
  }

  if (!rawToken) {
    return `${baseOrigin}/i/invalid`;
  }

  return `${baseOrigin}/i/${encodeURIComponent(rawToken)}`;
}

export function buildBuiltInGuestbookLink(rawToken: string | null, appOrigin: string): string {
  const baseOrigin = appOrigin.replace(/\/+$/, "");
  if (!rawToken) return `${baseOrigin}/i/invalid`;
  return `${baseOrigin}/i/${encodeURIComponent(rawToken)}`;
}

export function buildWhatsAppUrl(normalizedNumber: string, message: string): string {
  return `https://wa.me/${normalizedNumber}?text=${encodeURIComponent(message)}`;
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "event";
}
