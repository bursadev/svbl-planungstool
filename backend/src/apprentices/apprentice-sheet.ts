import ExcelJS from 'exceljs';
import { parseCsv } from '../common/csv.js';
import { CellError, normalizeKey, parseDate } from '../common/tabular.js';
import { AHV_NUMBER } from './dto/apprentice.dto.js';

/**
 * The file the Berufsschulen fill in for SVBL: one row per Lernende/r of a
 * class. Excel (.xlsx) is the format handed out; CSV is
 * read too. Reading turns every cell into text, dates as `YYYY-MM-DD`.
 */

export type SheetField =
  'lastName' | 'firstName' | 'birthDate' | 'ahvNumber' | 'email' | 'classCode';

export interface SheetColumn {
  field: SheetField;
  header: string;
  /** Other headers schools are likely to write; matched like the header. */
  aliases: string[];
  width: number;
  note: string;
}

export const SHEET_COLUMNS: SheetColumn[] = [
  {
    field: 'lastName',
    header: 'Nachname',
    aliases: ['Name', 'Familienname'],
    width: 22,
    note: 'Pflicht.',
  },
  {
    field: 'firstName',
    header: 'Vorname',
    aliases: [],
    width: 18,
    note: 'Pflicht.',
  },
  {
    field: 'birthDate',
    header: 'Geburtsdatum',
    aliases: ['Geb.-Datum', 'Geburtstag', 'Geb. Datum'],
    width: 14,
    note: 'TT.MM.JJJJ.',
  },
  {
    field: 'ahvNumber',
    header: 'AHV-Nummer',
    aliases: [
      'AHV',
      'AHV-Nr.',
      'AHV-Nr',
      'AHVN13',
      'Sozialversicherungsnummer',
    ],
    width: 18,
    note: '756.1234.5678.97, mit oder ohne Punkte.',
  },
  {
    field: 'email',
    header: 'E-Mail',
    aliases: ['Email', 'E-Mail-Adresse', 'Mail'],
    width: 30,
    note: 'Adresse der Lernenden.',
  },
  {
    field: 'classCode',
    header: 'Klasse',
    aliases: ['Klassenbezeichnung', 'Klassen-Code'],
    width: 14,
    note: 'Wie die Schule die Klasse nennt, z. B. LOF26a.',
  },
];

/**
 * The template's columns: one file per class, so no «Klasse» column. A file
 * that has one anyway is checked against the class it is imported into.
 */
const TEMPLATE_COLUMNS = SHEET_COLUMNS.filter((c) => c.field !== 'classCode');

/** One data row of the file; empty cells are absent. */
export interface SheetRow {
  /** Row number as Excel shows it (the header is above). */
  line: number;
  values: Partial<Record<SheetField, string>>;
}

export interface Sheet {
  /** Excel row of the header. */
  headerLine: number;
  /** The fields whose column is in the file. */
  fields: Set<SheetField>;
  rows: SheetRow[];
}

const BY_HEADER = new Map<string, SheetField>(
  SHEET_COLUMNS.flatMap((c) =>
    [c.header, ...c.aliases].map((h) => [headerKey(h), c.field] as const),
  ),
);

function headerKey(header: string): string {
  return normalizeKey(header).replace(/[\s._-]/g, '');
}

const XLSX_MAGIC = Buffer.from('PK');

/** Reads an .xlsx or .csv file; throws `CellError` when it cannot be read or has no header row. */
export async function readSheet(bytes: Buffer): Promise<Sheet> {
  const table = bytes.subarray(0, 2).equals(XLSX_MAGIC)
    ? await readXlsx(bytes)
    : readCsvBytes(bytes);
  // The header is the first of the first 10 rows that names «Nachname» and «Vorname»:
  // a school may put a title above it.
  for (const [index, cells] of table.slice(0, 10).entries()) {
    const mapped = cells.map((cell) => BY_HEADER.get(headerKey(cell)));
    if (!mapped.includes('lastName') || !mapped.includes('firstName')) {
      continue;
    }
    const rows: SheetRow[] = [];
    table.slice(index + 1).forEach((cellsOfRow, offset) => {
      const values: SheetRow['values'] = {};
      mapped.forEach((field, i) => {
        const value = cellsOfRow[i]?.trim();
        if (field && value && values[field] === undefined)
          values[field] = value;
      });
      // A row with only a class code is an unused line.
      if (Object.keys(values).some((field) => field !== 'classCode')) {
        rows.push({ line: index + offset + 2, values });
      }
    });
    return {
      headerLine: index + 1,
      fields: new Set(mapped.filter((f): f is SheetField => !!f)),
      rows,
    };
  }
  throw new CellError(
    'Keine Kopfzeile mit «Nachname» und «Vorname» gefunden. Bitte die Vorlage verwenden.',
  );
}

async function readXlsx(bytes: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new CellError('Die Excel-Datei lässt sich nicht lesen.');
  }
  // The template's first sheet is «Lernende»; a school may add others behind it.
  const sheet = workbook.worksheets.find((ws) => ws.state === 'visible');
  if (!sheet) throw new CellError('Die Excel-Datei hat kein Tabellenblatt.');
  const table: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cells[col - 1] = cellText(cell.value);
    });
    table[rowNumber - 1] = Array.from(cells, (c) => c ?? '');
  });
  return Array.from(table, (r) => r ?? []);
}

/** The text of a cell; dates as `YYYY-MM-DD`, numbers without exponent. */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    return Number.isInteger(value) ? value.toFixed(0) : String(value);
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return String(value);
  }
  if ('richText' in value) return value.richText.map((r) => r.text).join('');
  if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
  if ('text' in value) return String(value.text);
  return '';
}

/** UTF-8 (Excel's «CSV UTF-8»), else Windows-1252 (plain «CSV» on Swiss Windows). */
function readCsvBytes(bytes: Buffer): string[][] {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return parseCsv(text);
}

/** `756.1234.5678.97` from any spelling with 13 digits; checks the check digit. */
export function parseAhv(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 13 || !digits.startsWith('756')) {
    throw new CellError('13 Ziffern mit 756 am Anfang erwartet.');
  }
  // EAN-13: weights 1 and 3 alternate from the left; the 13th digit completes the sum to a multiple of 10.
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(digits[i]) * (i % 2 ? 3 : 1);
  if ((10 - (sum % 10)) % 10 !== Number(digits[12])) {
    throw new CellError(
      'Die Prüfziffer stimmt nicht; bitte die Nummer prüfen.',
    );
  }
  const formatted = `${digits.slice(0, 3)}.${digits.slice(3, 7)}.${digits.slice(7, 11)}.${digits.slice(11)}`;
  if (!AHV_NUMBER.test(formatted)) throw new CellError('Ungültige AHV-Nummer.');
  return formatted;
}

/** A birth date in the past and after 1950. */
export function parseBirthDate(raw: string): string {
  const value = parseDate(raw);
  const today = new Date().toISOString().slice(0, 10);
  if (value >= today || value < '1950-01-01') {
    throw new CellError('Kein plausibles Geburtsdatum.');
  }
  return value;
}

/** The template handed to the schools: the sheet «Lernende» and a sheet «Anleitung». */
export async function templateXlsx(classCode?: string): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SVBL Planung';
  const sheet = workbook.addWorksheet('Lernende', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = TEMPLATE_COLUMNS.map((c) => ({
    header: c.header,
    key: c.field,
    width: c.width,
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEFEFEF' },
  };
  // Typed dates stay dates; the AHV number stays text so Excel keeps the dots.
  sheet.getColumn('birthDate').numFmt = 'dd.mm.yyyy';
  sheet.getColumn('ahvNumber').numFmt = '@';

  const help = workbook.addWorksheet('Anleitung');
  help.getColumn(1).width = 18;
  help.getColumn(2).width = 80;
  help.addRow([
    classCode
      ? `Lernende der Klasse ${classCode} für SVBL`
      : 'Lernende für SVBL',
  ]).font = { bold: true, size: 14 };
  help.addRow([]);
  help.addRow([
    'So geht es',
    'Eine Datei pro Klasse, pro Lernende/r eine Zeile im Blatt «Lernende». Die Kopfzeile bitte nicht ändern.',
  ]);
  help.addRow([
    'Erkennung',
    'Wir erkennen Lernende, die wir schon kennen, über die AHV-Nummer, sonst über die E-Mail, sonst über Name und Geburtsdatum. Bitte pro Zeile mindestens eines davon angeben.',
  ]);
  help.addRow([]);
  help.addRow(['Spalte', 'Inhalt']).font = { bold: true };
  for (const c of TEMPLATE_COLUMNS) help.addRow([c.header, c.note]);
  help.getColumn(2).alignment = { wrapText: true, vertical: 'top' };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
