import ExcelJS from "exceljs";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 5000;

/**
 * Mitigates CSV/Excel formula injection (OWASP recommendation).
 * Any cell beginning with =, +, -, @, \t, or \r is prefixed with a single quote.
 */
export function sanitizeSpreadsheetCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (!str) return "";
  const first = str[0];
  if (first === "=" || first === "+" || first === "-" || first === "@" || first === "\t" || first === "\r") {
    return `'${str}`;
  }
  return str;
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const headerLine = headers.map((h) => escapeCsvField(sanitizeSpreadsheetCell(h))).join(",");
  const dataLines = rows.map((row) =>
    row.map((cell) => escapeCsvField(sanitizeSpreadsheetCell(cell))).join(","),
  );
  // UTF-8 BOM ensures Excel opens Indonesian/Unicode characters cleanly
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}

/**
 * RFC 4180 CSV parser supporting BOM, quoted fields, escaped quotes, and CRLF/LF.
 */
export function parseCsvText(rawText: string): { headers: string[]; rows: string[][] } {
  const text = rawText.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (char === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      i++;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== "")) {
    records.push(currentRow);
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h, idx) => h || `Column ${idx + 1}`);
  const rows = records.slice(1).map((row) => headers.map((_, idx) => row[idx] ?? ""));

  return { headers, rows };
}

function extractExcelCellValue(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
  }
  return "";
}

export async function parseImportSpreadsheet(
  buffer: Buffer,
  filename: string,
): Promise<{ headers: string[]; rows: string[][] }> {
  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new Error("Ukuran file maksimal 5 MB.");
  }

  const lower = filename.toLowerCase();

  let parsed: { headers: string[]; rows: string[][] };

  if (lower.endsWith(".csv")) {
    parsed = parseCsvText(buffer.toString("utf8"));
  } else if (lower.endsWith(".xlsx")) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new Error("File Excel tidak memiliki sheet yang dapat dibaca.");
    }

    const allRows: string[][] = [];
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      const colCount = Math.max(row.cellCount, 1);
      for (let c = 1; c <= colCount; c++) {
        cells.push(extractExcelCellValue(row.getCell(c).value));
      }
      if (cells.some((cell) => cell !== "")) {
        allRows.push(cells);
      }
    });

    if (allRows.length === 0) {
      return { headers: [], rows: [] };
    }

    const maxCols = Math.max(...allRows.map((r) => r.length));
    const headers = Array.from({ length: maxCols }, (_, idx) => allRows[0][idx] || `Column ${idx + 1}`);
    const rows = allRows.slice(1).map((r) => headers.map((_, idx) => r[idx] ?? ""));
    parsed = { headers, rows };
  } else {
    throw new Error("Format file tidak didukung. Gunakan .csv atau .xlsx.");
  }

  if (parsed.rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Jumlah baris melebihi batas maksimal (${MAX_IMPORT_ROWS} baris).`);
  }

  return parsed;
}

export function guessGuestColumnMapping(headers: string[]): {
  nameColumn: number;
  phoneColumn: number | null;
  locationColumn: number | null;
  notesColumn: number | null;
} {
  let nameColumn = 0;
  let phoneColumn: number | null = null;
  let locationColumn: number | null = null;
  let notesColumn: number | null = null;

  headers.forEach((raw, idx) => {
    const h = raw.toLowerCase();
    if (/nama|name|tamu|guest|penerima/.test(h)) {
      nameColumn = idx;
    } else if (/wa|whatsapp|hp|phone|telp|telepon|nomor|number/.test(h) && phoneColumn === null) {
      phoneColumn = idx;
    } else if (/kota|city|lokasi|location|alamat|address|domisili/.test(h) && locationColumn === null) {
      locationColumn = idx;
    } else if (/catatan|note|keterangan|grup|group|tag/.test(h) && notesColumn === null) {
      notesColumn = idx;
    }
  });

  return { nameColumn, phoneColumn, locationColumn, notesColumn };
}
