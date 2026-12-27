import { MAX_IMPORT_ROWS } from './policy';
import type { CustomerSegment } from './types';

export interface NormalizedImportRow {
  company: string;
  author_role: string;
  segment: CustomerSegment;
  arr_eur: number;
  channel: string;
  language: 'fr' | 'en';
  text: string;
}

export interface ParsedImportBundle {
  source_detected: string;
  rows: NormalizedImportRow[];
}

const SEGMENT_DEFAULT_ARR: Record<CustomerSegment, number> = {
  enterprise: 80_000,
  mid_market: 25_000,
  smb: 6_000,
};

const FR_MARKERS = ['le ', 'la ', 'les ', 'des ', 'notre ', 'nous ', 'avec ', 'pour ', 'é', 'è', 'ê'];

function normalizeKey(k: string): string {
  return k.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function normalizeRow(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const nk = normalizeKey(k);
    if (nk) out[nk] = v;
  }
  return out;
}

function pickStr(row: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const k of keys) {
    const val = row[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return fallback;
}

function normalizeSegment(raw: string): CustomerSegment {
  const v = raw.trim().toLowerCase();
  if (/(ent|grand|large|key|strategic|corp)/.test(v)) return 'enterprise';
  if (/(smb|small|startup|starter|free|tpe|pme)/.test(v)) return 'smb';
  return 'mid_market';
}

function normalizeChannel(raw: string, sourceDetected: string): string {
  const v = `${raw} ${sourceDetected}`.trim().toLowerCase();
  if (/(email|mail)/.test(v)) return 'email';
  if (/(intercom|in_app|inapp|chat|widget)/.test(v)) return 'in_app';
  if (/(slack|community|forum|discord)/.test(v)) return 'community';
  return 'support_ticket';
}

function normalizeLanguage(raw: string, text: string): 'fr' | 'en' {
  const v = raw.trim().toLowerCase();
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('fr')) return 'fr';
  const low = text.toLowerCase();
  return FR_MARKERS.some((m) => low.includes(m)) ? 'fr' : 'en';
}

function parseArrEur(row: Record<string, unknown>, segment: CustomerSegment): number {
  for (const key of ['arr_eur', 'arr', 'acv', 'contract_value', 'revenue', 'mrr']) {
    const raw = row[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    let s = String(raw).trim().replace(/[€$\s\u00a0]/g, '');
    if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (s.includes(',') && !s.includes('.')) {
      s = s.replace(',', '.');
    }
    const cleaned = s.replace(/[^\d.]/g, '');
    if (!cleaned) continue;
    const num = Number(cleaned);
    if (Number.isFinite(num)) {
      return Math.max(0, Math.round(key === 'mrr' ? num * 12 : num));
    }
  }
  return SEGMENT_DEFAULT_ARR[segment];
}

function detectSource(rows: Array<Record<string, unknown>>, fmt: 'csv' | 'json', hint: string): string {
  const h = hint.trim().toLowerCase();
  if (h && h !== 'auto') return h;
  const keys = new Set<string>();
  for (const r of rows.slice(0, 5)) {
    for (const k of Object.keys(r)) keys.add(k);
  }
  if (
    keys.has('issue_key') ||
    keys.has('issuetype') ||
    keys.has('jira_key') ||
    keys.has('epic_link') ||
    (keys.has('summary') && keys.has('description'))
  ) {
    return 'jira';
  }
  if (keys.has('board') || keys.has('pulse') || keys.has('group_title') || keys.has('monday_id')) {
    return 'monday';
  }
  if (keys.has('ticket_id') || keys.has('requester') || keys.has('organization') || keys.has('zendesk_id')) {
    return 'zendesk';
  }
  if (keys.has('conversation_id') || keys.has('intercom_id') || (keys.has('body') && keys.has('account'))) {
    return 'intercom';
  }
  return fmt === 'csv' ? 'csv_excel' : 'json_import';
}

function parseCsvRecords(content: string): string[][] {
  const cleaned = content.replace(/^\ufeff/, '').trim();
  if (!cleaned) return [];
  const firstLine = cleaned.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) records.push(row);
  return records;
}

function parseRawRows(fmt: 'csv' | 'json', content: string): Array<Record<string, unknown>> {
  const cleaned = content.replace(/^\ufeff/, '').trim();
  if (!cleaned) return [];
  if (fmt === 'json') {
    const parsed = JSON.parse(cleaned);
    let arr: unknown[];
    if (Array.isArray(parsed)) {
      arr = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const wrapperKey = ['rows', 'items', 'issues', 'tickets', 'feedbacks'].find((k) => Array.isArray(obj[k]));
      arr = wrapperKey ? (obj[wrapperKey] as unknown[]) : [obj];
    } else {
      throw new Error('Format JSON non supporté : tableau ou objet attendu.');
    }
    if (arr.length > MAX_IMPORT_ROWS) {
      throw new Error(`Trop de lignes (${arr.length} > limite ${MAX_IMPORT_ROWS}).`);
    }
    return arr
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(normalizeRow);
  }

  const records = parseCsvRecords(cleaned);
  if (records.length < 2) return [];
  const dataLines = records.slice(1);
  if (dataLines.length > MAX_IMPORT_ROWS) {
    throw new Error(`Trop de lignes (${dataLines.length} > limite ${MAX_IMPORT_ROWS}).`);
  }
  const headers = records[0].map(normalizeKey);
  return dataLines.map((cols) => {
    const rec: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) rec[h] = cols[idx] ?? '';
    });
    return rec;
  });
}

function extractText(row: Record<string, unknown>): string {
  const title = pickStr(row, ['summary', 'title', 'subject']);
  const body = pickStr(row, ['text', 'description', 'body', 'comment', 'message', 'content', 'feedback']);
  if (title && body && !body.toLowerCase().includes(title.toLowerCase())) {
    return `${title} — ${body}`;
  }
  return body || title;
}

export function parseAndNormalizeImport(
  fmt: 'csv' | 'json',
  content: string,
  sourceHint = 'auto',
): ParsedImportBundle {
  const rawRows = parseRawRows(fmt, content);
  const source_detected = detectSource(rawRows, fmt, sourceHint);
  const rows: NormalizedImportRow[] = [];

  for (const r of rawRows) {
    const text = extractText(r);
    if (text.length < 5) continue;
    const segment = normalizeSegment(pickStr(r, ['segment', 'tier', 'plan', 'customer_segment'], 'mid_market'));
    const arr_eur = parseArrEur(r, segment);
    const company = pickStr(r, ['company', 'organization', 'account', 'customer', 'client', 'org'], 'Client Import');
    const author_role = pickStr(
      r,
      ['author_role', 'role', 'requester', 'reporter', 'author'],
      `Import (${source_detected})`,
    );
    const channel = normalizeChannel(pickStr(r, ['channel', 'source', 'origin']), source_detected);
    const language = normalizeLanguage(pickStr(r, ['language', 'lang', 'locale']), text);
    rows.push({
      company,
      author_role,
      segment,
      arr_eur,
      channel,
      language,
      text: text.slice(0, 4000),
    });
  }

  return { source_detected, rows };
}
