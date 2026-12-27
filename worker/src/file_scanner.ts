import { MAX_IMPORT_BYTES } from './policy';

export interface FileScanThreat {
  code: string;
  severity: 'critical' | 'high' | 'warning';
  detail: string;
}

export interface FileScanReport {
  clean: boolean;
  engine: string;
  sha256: string;
  bytes_scanned: number;
  duration_ms: number;
  threats: FileScanThreat[];
  warnings: string[];
  formulas_neutralized: number;
  clamav_checked: boolean;
}

const FORBIDDEN_EXTENSIONS = [
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.js', '.mjs',
  '.scr', '.com', '.pif', '.jar', '.zip', '.rar', '.7z', '.gz', '.tar',
  '.xlsm', '.docm', '.pptm', '.pdf', '.html', '.htm', '.svg', '.php',
];

const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$' + 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const MALICIOUS_PATTERNS: Array<{ code: string; regex: RegExp; detail: string }> = [
  {
    code: 'ACTIVE_SCRIPT_TAG',
    regex: /<\s*script\b|<\/\s*script\s*>|javascript\s*:|vbscript\s*:/i,
    detail: 'Contenu actif / script HTML/JS détecté',
  },
  {
    code: 'DATA_HTML_URI',
    regex: /data\s*:\s*text\/html/i,
    detail: 'URI data:text/html potentiellement malveillante détectée',
  },
  {
    code: 'SERVER_SCRIPT_TAG',
    regex: /<\?php\b|<%[\s=]/i,
    detail: 'Balise de script serveur (PHP/ASP) détectée',
  },
  {
    code: 'SHELL_EXEC_PAYLOAD',
    regex: /\b(?:powershell(?:\.exe)?\s+-(?:enc|encodedcommand|nop|w\s+hidden)|invoke-expression\b|cmd\.exe\s*\/c|\/bin\/(?:ba)?sh\s+-c|(?:curl|wget)\s+https?:\/\/[^\n|]+\|\s*(?:ba)?sh)\b/i,
    detail: 'Commande système / PowerShell exécutable détectée',
  },
  {
    code: 'BASE64_EXECUTABLE',
    regex: /\b(?:TVqQAAMAAAA|f0VMRgIBAQ)/,
    detail: 'Binaire exécutable encodé en Base64 (PE/ELF) détecté',
  },
  {
    code: 'CSV_DDE_RCE',
    regex: /(?:^|[,;\n\r"])\s*[=+\-@]\s*(?:cmd|powershell|mshta|wscript|cscript|exec|system|webservice|importxml|msexcel)\s*[|(]/i,
    detail: 'Injection de formule Excel / DDE dangereuse détectée (OWASP CSV Injection)',
  },
];

const MAX_JSON_DEPTH = 16;

function checkJsonDepth(text: string): number {
  let depth = 0;
  let maxDepth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') {
      depth += 1;
      if (depth > maxDepth) maxDepth = depth;
    } else if (ch === '}' || ch === ']') {
      depth = Math.max(0, depth - 1);
    }
  }
  return maxDepth;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function neutralizeCsvCell(value: string | number): string {
  const text = String(value);
  if (/^\s*[=+\-@]/.test(text) && !/^\s*[+-]?\d+(?:[.,\s]\d+)*(?:\s*[€$%])?\s*$/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export async function scanImportContent(
  content: string,
  fmt: 'csv' | 'json',
  filename?: string,
): Promise<FileScanReport> {
  const t0 = performance.now();
  const bytes = new TextEncoder().encode(content);
  const sha256 = await sha256Hex(bytes);
  const threats: FileScanThreat[] = [];
  const warnings: string[] = [];

  if (bytes.length === 0) {
    threats.push({ code: 'EMPTY_FILE', severity: 'high', detail: 'Le fichier importé est vide.' });
  } else if (bytes.length > MAX_IMPORT_BYTES) {
    threats.push({
      code: 'FILE_TOO_LARGE',
      severity: 'high',
      detail: `Taille dépassée (${bytes.length} octets > limite ${Math.round(MAX_IMPORT_BYTES / 1_000_000)} Mo).`,
    });
  }

  if (filename) {
    const low = filename.trim().toLowerCase();
    const bad = FORBIDDEN_EXTENSIONS.find((ext) => low.endsWith(ext));
    if (bad) {
      threats.push({
        code: 'FORBIDDEN_EXTENSION',
        severity: 'critical',
        detail: `Extension interdite (${bad}) : seuls .csv et .json sont acceptés.`,
      });
    }
  }

  if (content.includes('\u0000')) {
    threats.push({
      code: 'BINARY_NULL_BYTES',
      severity: 'critical',
      detail: 'Octets nuls binaires détectés dans un fichier texte.',
    });
  }

  const head = content.replace(/^\ufeff/, '').trimStart();
  if (
    head.startsWith('MZ') ||
    head.startsWith('\u007fELF') ||
    head.startsWith('PK\u0003\u0004') ||
    head.startsWith('%PDF-') ||
    head.startsWith('#!')
  ) {
    threats.push({
      code: 'DISGUISED_BINARY',
      severity: 'critical',
      detail: 'En-tête binaire ou exécutable déguisé détecté (PE/ELF/ZIP/PDF/Script).',
    });
  }

  let ctrlCount = 0;
  for (let i = 0; i < content.length; i += 1) {
    const code = content.charCodeAt(i);
    if (code < 32 && code !== 10 && code !== 13 && code !== 9) ctrlCount += 1;
  }
  if (content.length > 0 && ctrlCount / content.length > 0.01) {
    threats.push({
      code: 'EXCESSIVE_CONTROL_CHARS',
      severity: 'high',
      detail: 'Proportion anormale de caractères de contrôle binaires.',
    });
  }

  if (content.includes(EICAR_SIGNATURE)) {
    threats.push({
      code: 'MALWARE_EICAR_SIGNATURE',
      severity: 'critical',
      detail: 'Signature antivirus EICAR détectée — fichier bloqué avant ingestion.',
    });
  }

  for (const rule of MALICIOUS_PATTERNS) {
    if (rule.regex.test(content)) {
      threats.push({ code: rule.code, severity: 'critical', detail: rule.detail });
    }
  }

  if (fmt === 'json' && checkJsonDepth(content) > MAX_JSON_DEPTH) {
    threats.push({
      code: 'JSON_DEPTH_BOMB',
      severity: 'high',
      detail: `Profondeur JSON excessive (> ${MAX_JSON_DEPTH} niveaux).`,
    });
  }

  return {
    clean: threats.length === 0,
    engine: 'pulsepo-edge-file-scanner-v1',
    sha256,
    bytes_scanned: bytes.length,
    duration_ms: Number((performance.now() - t0).toFixed(2)),
    threats,
    warnings,
    formulas_neutralized: 0,
    clamav_checked: false,
  };
}
