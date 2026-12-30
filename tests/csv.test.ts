import { describe, it } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  guessGuestColumnMapping,
  parseCsvText,
  parseImportSpreadsheet,
  sanitizeSpreadsheetCell,
  toCsv,
} from "@/lib/csv";

describe("CSV/XLSX import & safe CSV export", () => {
  it("parses RFC 4180 CSV with BOM and quoted commas", () => {
    const raw =
      '\uFEFFNama Lengkap,WhatsApp,Kota\r\n"Bapak Ahmad, M.Si",081234567890,"Jakarta, Selatan"\r\nSari,,Bandung\r\n';
    const parsed = parseCsvText(raw);
    assert.deepEqual(parsed.headers, ["Nama Lengkap", "WhatsApp", "Kota"]);
    assert.deepEqual(parsed.rows, [
      ["Bapak Ahmad, M.Si", "081234567890", "Jakarta, Selatan"],
      ["Sari", "", "Bandung"],
    ]);
    assert.deepEqual(guessGuestColumnMapping(parsed.headers), {
      nameColumn: 0,
      phoneColumn: 1,
      locationColumn: 2,
      notesColumn: null,
    });
  });

  it("parses XLSX buffers cleanly", async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Guests");
    sheet.addRow(["Nama", "No WA", "Kota"]);
    sheet.addRow(["Budi Santoso", "081299990000", "Surabaya"]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const parsed = await parseImportSpreadsheet(buffer, "tamu.xlsx");
    assert.deepEqual(parsed.headers, ["Nama", "No WA", "Kota"]);
    assert.deepEqual(parsed.rows, [["Budi Santoso", "081299990000", "Surabaya"]]);
  });

  it("rejects unsupported file extensions", async () => {
    await assert.rejects(() => parseImportSpreadsheet(Buffer.from("hi"), "file.pdf"));
  });

  it("mitigates spreadsheet formula injection on export", () => {
    assert.equal(sanitizeSpreadsheetCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeSpreadsheetCell("@SUM(1+1)"), "'@SUM(1+1)");
    assert.equal(sanitizeSpreadsheetCell("-1+2"), "'-1+2");
    assert.equal(sanitizeSpreadsheetCell("Normal text"), "Normal text");

    const csv = toCsv(["Name", "Formula"], [["Budi", "=1+1"]]);
    assert.ok(csv.includes("'=1+1"));
    assert.equal(csv.startsWith("\uFEFF"), true);
  });
});
