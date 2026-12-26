from __future__ import annotations

import json
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
COV_JSON = BACKEND_DIR / ".coverage.json"

LAYER_ORDER = ("constants", "domain", "storage", "providers", "services", "api", "mcp")


def classify_layer(rel_path: str) -> str:
    norm = rel_path.replace("\\", "/")
    if "/constants/" in norm:
        return "constants"
    if "/domain/" in norm:
        return "domain"
    if "/storage/" in norm:
        return "storage"
    if "/providers/" in norm:
        return "providers"
    if "/services/" in norm:
        return "services"
    if "/api/" in norm:
        return "api"
    if norm.endswith("mcp_server.py"):
        return "mcp"
    return "other"


def main() -> int:
    cmd = [
        "uv",
        "run",
        "pytest",
        "--cov=pulsepo",
        f"--cov-report=json:{COV_JSON}",
        "--cov-report=term-missing:skip-covered",
        "-q",
    ]
    res = subprocess.run(cmd, cwd=BACKEND_DIR, check=False)
    if res.returncode != 0 or not COV_JSON.exists():
        return res.returncode or 1

    data = json.loads(COV_JSON.read_text(encoding="utf-8"))
    by_layer: dict[str, list[tuple[str, int, int]]] = defaultdict(list)
    for fpath, info in sorted(data.get("files", {}).items()):
        if fpath.endswith("__init__.py"):
            continue
        summary = info.get("summary", {})
        covered = int(summary.get("covered_lines", 0))
        num_stmts = int(summary.get("num_statements", 0))
        layer = classify_layer(fpath)
        by_layer[layer].append((Path(fpath).name, covered, num_stmts))

    print("\n=== Backend Coverage by Architecture Layer ===")
    print(f"{'Layer':<14} {'Modules':>7} {'Covered/Total':>15} {'Coverage':>10}")
    print("-" * 50)
    grand_cov = 0
    grand_tot = 0
    for layer in LAYER_ORDER:
        entries = by_layer.get(layer, [])
        if not entries:
            continue
        cov = sum(c for _, c, _ in entries)
        tot = sum(t for _, _, t in entries)
        grand_cov += cov
        grand_tot += tot
        pct = (cov / tot * 100.0) if tot else 100.0
        print(f"{layer:<14} {len(entries):>7} {f'{cov}/{tot}':>15} {pct:>9.1f}%")
    print("-" * 50)
    total_pct = (grand_cov / grand_tot * 100.0) if grand_tot else 100.0
    print(f"{'TOTAL':<14} {'':>7} {f'{grand_cov}/{grand_tot}':>15} {total_pct:>9.1f}%")
    COV_JSON.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
