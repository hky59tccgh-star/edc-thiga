"""Pre-import file security & antivirus scanner (magic bytes, EICAR, scripts, CSV DDE, ClamAV)."""

from __future__ import annotations

import hashlib
import os
import re
import socket
import struct
import time
from dataclasses import asdict, dataclass, field
from typing import Any, Literal

from pulsepo.constants.policy import MAX_IMPORT_BYTES

ScanFormat = Literal["csv", "json"]

_ALLOWED_EXTENSIONS = {".csv", ".json", ".txt"}
_FORBIDDEN_EXTENSIONS = {
    ".exe", ".dll", ".bat", ".cmd", ".sh", ".ps1", ".vbs", ".js", ".mjs",
    ".scr", ".com", ".pif", ".jar", ".zip", ".rar", ".7z", ".gz", ".tar",
    ".xlsm", ".docm", ".pptm", ".pdf", ".html", ".htm", ".svg", ".php",
}

_BINARY_MAGIC_PREFIXES: tuple[tuple[bytes, str], ...] = (
    (b"MZ", "Exécutable Windows (PE/MZ) déguisé"),
    (b"\x7fELF", "Exécutable Linux (ELF) déguisé"),
    (b"\xfe\xed\xfa", "Exécutable macOS (Mach-O) déguisé"),
    (b"\xcf\xfa\xed\xfe", "Exécutable macOS (Mach-O 64-bit) déguisé"),
    (b"PK\x03\x04", "Archive ZIP / Office macro (PK) non autorisée"),
    (b"%PDF-", "Document PDF non autorisé dans un import CSV/JSON"),
    (b"\x1f\x8b\x08", "Archive compressée GZIP non autorisée"),
    (b"Rar!\x1a\x07", "Archive RAR non autorisée"),
    (b"7z\xbc\xaf\x27\x1c", "Archive 7-Zip non autorisée"),
    (b"#!", "Script exécutable shell (shebang #!) non autorisé"),
)

# Standard EICAR antivirus test signature (split to stay neutral in static tooling while matching verbatim)
_EICAR_PART_A = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$"
_EICAR_PART_B = "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
EICAR_SIGNATURE = _EICAR_PART_A + _EICAR_PART_B

_MALICIOUS_CONTENT_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    ("ACTIVE_SCRIPT_TAG", re.compile(r"<\s*script\b|</\s*script\s*>|javascript\s*:|vbscript\s*:", re.IGNORECASE),
     "Contenu actif / script HTML/JS détecté"),
    ("DATA_HTML_URI", re.compile(r"data\s*:\s*text/html", re.IGNORECASE),
     "URI data:text/html potentiellement malveillante détectée"),
    ("SERVER_SCRIPT_TAG", re.compile(r"<\?php\b|<%[\s=]", re.IGNORECASE),
     "Balise de script serveur (PHP/ASP) détectée"),
    ("SHELL_EXEC_PAYLOAD", re.compile(
        r"\b(?:powershell(?:\.exe)?\s+-(?:enc|encodedcommand|nop|w\s+hidden)|"
        r"invoke-expression\b|cmd\.exe\s*/c|/bin/(?:ba)?sh\s+-c|"
        r"(?:curl|wget)\s+https?://[^\n|]+\|\s*(?:ba)?sh)\b", re.IGNORECASE),
     "Commande système / PowerShell exécutable détectée"),
    ("BASE64_EXECUTABLE", re.compile(r"\b(?:TVqQAAMAAAA|f0VMRgIBAQ)", re.DOTALL),
     "Binaire exécutable encodé en Base64 (PE/ELF) détecté"),
    ("CSV_DDE_RCE", re.compile(
        r'(?:^|[,;\n\r"])\s*[=+\-@]\s*(?:cmd|powershell|mshta|wscript|cscript|exec|system|webservice|importxml|msexcel)\s*[|(]',
        re.IGNORECASE),
     "Injection de formule Excel / DDE dangereuse détectée (OWASP CSV Injection)"),
)

_FORMULA_START_RE = re.compile(r"^\s*[=+\-@]")
_NUMERIC_RE = re.compile(r"^\s*[+-]?\d+(?:[.,\s]\d+)*(?:\s*[€$%])?\s*$")
_MAX_JSON_DEPTH = 16


@dataclass
class FileScanThreat:
    code: str
    severity: Literal["critical", "high", "warning"]
    detail: str


@dataclass
class FileScanReport:
    clean: bool
    engine: str
    sha256: str
    bytes_scanned: int
    duration_ms: float
    threats: list[FileScanThreat] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    formulas_neutralized: int = 0
    clamav_checked: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "clean": self.clean,
            "engine": self.engine,
            "sha256": self.sha256,
            "bytes_scanned": self.bytes_scanned,
            "duration_ms": self.duration_ms,
            "threats": [asdict(t) for t in self.threats],
            "warnings": self.warnings,
            "formulas_neutralized": self.formulas_neutralized,
            "clamav_checked": self.clamav_checked,
        }


def _check_json_depth(text: str) -> int:
    depth = 0
    max_depth = 0
    in_string = False
    escaped = False
    for ch in text:
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            continue
        if ch == '"':
            in_string = True
        elif ch in "{[":
            depth += 1
            max_depth = max(max_depth, depth)
        elif ch in "}]":
            depth = max(0, depth - 1)
    return max_depth


def _scan_with_clamd(raw: bytes) -> tuple[bool, str | None]:
    """Stream bytes in-memory to ClamAV clamd via INSTREAM protocol if configured."""
    host = os.getenv("CLAMAV_HOST", "").strip()
    if not host:
        return False, None
    port = int(os.getenv("CLAMAV_PORT", "3310") or 3310)
    timeout = float(os.getenv("CLAMAV_TIMEOUT_SECONDS", "5.0") or 5.0)
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.sendall(b"zINSTREAM\x00")
            chunk_size = 8192
            for idx in range(0, len(raw), chunk_size):
                chunk = raw[idx : idx + chunk_size]
                sock.sendall(struct.pack("!I", len(chunk)) + chunk)
            sock.sendall(struct.pack("!I", 0))
            reply = sock.recv(4096).decode("utf-8", errors="replace").strip("\x00 \r\n")
        if reply.endswith("OK"):
            return True, None
        if "FOUND" in reply:
            return True, reply
        return False, f"Réponse ClamAV inattendue : {reply}"
    except OSError as exc:
        if os.getenv("CLAMAV_FAIL_CLOSED", "false").lower() == "true":
            return True, f"ClamAV indisponible en mode fail-closed ({exc})"
        return False, None


def neutralize_csv_cell(value: Any) -> str:
    """Protect exported CSV cells against OWASP Excel Formula/DDE Injection."""
    text = str(value)
    if _FORMULA_START_RE.match(text) and not _NUMERIC_RE.match(text):
        return f"'{text}"
    return text


def scan_import_bytes(
    raw: bytes,
    fmt: ScanFormat,
    filename: str | None = None,
) -> FileScanReport:
    """Run layered pre-import antivirus & structural scan before any parsing."""
    t0 = time.perf_counter()
    sha256 = hashlib.sha256(raw).hexdigest()
    threats: list[FileScanThreat] = []
    warnings: list[str] = []

    if len(raw) == 0:
        threats.append(FileScanThreat("EMPTY_FILE", "high", "Le fichier importé est vide."))
    elif len(raw) > MAX_IMPORT_BYTES:
        threats.append(
            FileScanThreat(
                "FILE_TOO_LARGE",
                "high",
                f"Taille dépassée ({len(raw)} octets > limite {MAX_IMPORT_BYTES // 1_000_000} Mo).",
            )
        )

    if filename:
        low_name = filename.strip().lower()
        for bad_ext in _FORBIDDEN_EXTENSIONS:
            if low_name.endswith(bad_ext):
                threats.append(
                    FileScanThreat(
                        "FORBIDDEN_EXTENSION",
                        "critical",
                        f"Extension interdite ({bad_ext}) : seuls .csv et .json sont acceptés.",
                    )
                )
                break
        else:
            if "." in low_name and not any(low_name.endswith(ext) for ext in _ALLOWED_EXTENSIONS):
                warnings.append(f"Extension inhabituelle détectée : {filename}")

    if b"\x00" in raw:
        threats.append(
            FileScanThreat("BINARY_NULL_BYTES", "critical", "Octets nuls binaires détectés dans un fichier texte.")
        )

    stripped_head = raw.lstrip(b"\xef\xbb\xbf \t\r\n")
    for magic, label in _BINARY_MAGIC_PREFIXES:
        if stripped_head.startswith(magic):
            threats.append(FileScanThreat("DISGUISED_BINARY", "critical", label))
            break

    text = ""
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        threats.append(
            FileScanThreat("INVALID_UTF8", "high", "Encodage non UTF-8 ou contenu binaire corrompu.")
        )

    if text:
        ctrl_count = sum(1 for ch in text if ord(ch) < 32 and ch not in "\n\r\t")
        if len(text) > 0 and (ctrl_count / len(text)) > 0.01:
            threats.append(
                FileScanThreat("EXCESSIVE_CONTROL_CHARS", "high", "Proportion anormale de caractères de contrôle.")
            )

        if EICAR_SIGNATURE in text:
            threats.append(
                FileScanThreat(
                    "MALWARE_EICAR_SIGNATURE",
                    "critical",
                    "Signature antivirus EICAR détectée — fichier bloqué avant ingestion.",
                )
            )

        for code, pattern, detail in _MALICIOUS_CONTENT_PATTERNS:
            if pattern.search(text):
                threats.append(FileScanThreat(code, "critical", detail))

        if fmt == "json" and _check_json_depth(text) > _MAX_JSON_DEPTH:
            threats.append(
                FileScanThreat(
                    "JSON_DEPTH_BOMB",
                    "high",
                    f"Profondeur JSON excessive (> {_MAX_JSON_DEPTH} niveaux).",
                )
            )

    clamav_checked, clam_hit = _scan_with_clamd(raw)
    if clam_hit:
        threats.append(FileScanThreat("CLAMAV_MALWARE_FOUND", "critical", f"ClamAV : {clam_hit}"))

    engine = "pulsepo-file-scanner+clamav" if clamav_checked else "pulsepo-file-scanner-v1"
    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return FileScanReport(
        clean=len(threats) == 0,
        engine=engine,
        sha256=sha256,
        bytes_scanned=len(raw),
        duration_ms=duration_ms,
        threats=threats,
        warnings=warnings,
        clamav_checked=clamav_checked,
    )


def scan_import_content(
    content: str,
    fmt: ScanFormat,
    filename: str | None = None,
) -> FileScanReport:
    """Scan UTF-8 file text before parsing."""
    return scan_import_bytes(content.encode("utf-8"), fmt=fmt, filename=filename)
