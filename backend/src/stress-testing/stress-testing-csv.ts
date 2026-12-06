/**
 * Analyseur CSV minimaliste mais strict, suffisant pour les sorties Phase 9.
 *
 * Il gère le BOM UTF-8, les fins de ligne CRLF/LF, les champs entre guillemets,
 * les guillemets échappés (`""`) et les sauts de ligne à l'intérieur d'un
 * champ. Il refuse en revanche tout ce qui rendrait les données ambiguës :
 * en-têtes vides/dupliqués, lignes de largeur incohérente, guillemets non
 * fermés. Aucune conversion numérique n'est faite ici : les valeurs restent
 * des chaînes, et les champs vides ne sont jamais remplacés par zéro.
 */

export interface ParsedCsv {
  headers: string[];
  rows: Array<Record<string, string>>;
}

const MAX_ROWS = 100_000;
const MAX_COLUMNS = 200;
const DANGEROUS_HEADERS = new Set(['__proto__', 'prototype', 'constructor']);

export function parseCsv(input: string): ParsedCsv {
  const text = input.replace(/^\uFEFF/, '');
  if (!text.trim()) throw new Error('CSV vide.');
  if (text.includes('\0')) throw new Error('Le CSV contient un octet NUL.');

  const rawRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let afterQuote = false;
  let line = 1;
  let i = 0;

  const pushField = () => {
    row.push(field);
    field = '';
    afterQuote = false;
  };

  const pushRow = () => {
    pushField();
    if (row.length > MAX_COLUMNS) {
      throw new Error(`Ligne ${line} : plus de ${MAX_COLUMNS} colonnes.`);
    }
    rawRows.push(row);
    row = [];
    if (rawRows.length > MAX_ROWS + 1) {
      throw new Error(`CSV trop volumineux (plus de ${MAX_ROWS} lignes).`);
    }
  };

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        afterQuote = true;
        i += 1;
        continue;
      }
      field += ch;
      if (ch === '\n') line += 1;
      i += 1;
      continue;
    }

    if (ch === '"') {
      if (field.length > 0 || afterQuote) {
        throw new Error(`Ligne ${line} : guillemet inattendu au milieu d'un champ.`);
      }
      inQuotes = true;
      i += 1;
      continue;
    }

    if (afterQuote && ch !== ',' && ch !== '\r' && ch !== '\n') {
      throw new Error(`Ligne ${line} : caractère après un guillemet fermant.`);
    }

    if (ch === ',') {
      pushField();
      i += 1;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
      line += 1;
      i += 1;
      continue;
    }

    field += ch;
    i += 1;
  }

  if (inQuotes) throw new Error(`Ligne ${line} : guillemet non fermé.`);
  if (field.length > 0 || row.length > 0 || afterQuote) pushRow();

  while (rawRows.length > 0 && rawRows[rawRows.length - 1].every((value) => value === '')) {
    rawRows.pop();
  }
  if (rawRows.length === 0) throw new Error('CSV vide.');

  const headers = rawRows[0].map((header) => header.trim());
  if (headers.length === 0) throw new Error('En-tête CSV absent.');
  const seen = new Set<string>();
  for (const header of headers) {
    if (!header) throw new Error('En-tête CSV vide.');
    if (DANGEROUS_HEADERS.has(header)) throw new Error(`En-tête CSV interdit : ${header}.`);
    if (seen.has(header)) throw new Error(`En-tête CSV dupliqué : ${header}.`);
    seen.add(header);
  }

  const rows: Array<Record<string, string>> = [];
  for (let r = 1; r < rawRows.length; r += 1) {
    const values = rawRows[r];
    if (values.length !== headers.length) {
      throw new Error(
        `Ligne ${r + 1} : ${values.length} colonne(s) au lieu de ${headers.length}.`,
      );
    }
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]] = values[c];
    }
    rows.push(record);
  }

  return { headers, rows };
}
