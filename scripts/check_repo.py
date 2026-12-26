from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAX_LINES = 500
WARN_LINES = 450
MAX_SKILL_LINES = 250
CHECK_EXTS = {".py", ".ts", ".tsx", ".css"}
SKIP_DIRS = {
    "node_modules",
    ".venv",
    "dist",
    "coverage",
    ".cloudflare",
    ".wrangler",
    "__pycache__",
    ".git",
    ".pytest_cache",
    ".ruff_cache",
}
FORBIDDEN_CLIENT_TOKENS = (
    "OPENROUTER_API_KEY",
    "TYPESAFE_API_KEY",
    "GEMINI_API_KEY",
    "HF_TOKEN",
    "JIRA_API_TOKEN",
    "LINEAR_API_KEY",
    "SLACK_WEBHOOK_URL",
    "MLFLOW_TRACKING_TOKEN",
    "MLFLOW_TRACKING_PASSWORD",
    "DATABRICKS_TOKEN",
    "VITE_API_KEY",
)
LIVE_SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("OpenRouter live key", re.compile(r"sk-or-v1-[A-Za-z0-9]{20,}")),
    ("HuggingFace live token", re.compile(r"\bhf_[A-Za-z0-9]{20,}\b")),
    ("Databricks PAT", re.compile(r"\bdapi[a-f0-9]{20,}\b")),
    ("GitHub PAT", re.compile(r"\bghp_[A-Za-z0-9]{20,}\b")),
    ("Slack bot token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{16,}\b")),
)


def iter_source_files() -> list[Path]:
    files: list[Path] = []
    for path in ROOT.rglob("*"):
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.is_file() and path.suffix in CHECK_EXTS:
            files.append(path)
    return sorted(files)


def check_file_lengths() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    for path in iter_source_files():
        line_count = len(path.read_text(encoding="utf-8").splitlines())
        rel = path.relative_to(ROOT)
        if line_count > MAX_LINES:
            errors.append(f"[FILE-LENGTH] {rel}: {line_count} lines (max {MAX_LINES})")
        elif line_count > WARN_LINES:
            warnings.append(f"[HEADROOM] {rel}: {line_count}/{MAX_LINES} lines (consider splitting)")
    return errors, warnings


def check_secrets_and_env() -> list[str]:
    errors: list[str] = []
    gitignore = ROOT / ".gitignore"
    if not gitignore.exists() or ".env" not in gitignore.read_text(encoding="utf-8").splitlines():
        errors.append("[SECURITY] .gitignore must explicitly ignore '.env'")

    client_dir = ROOT / "client" / "src"
    if client_dir.exists():
        for path in client_dir.rglob("*"):
            if not path.is_file() or path.suffix not in {".ts", ".tsx", ".js", ".jsx"}:
                continue
            content = path.read_text(encoding="utf-8")
            for token in FORBIDDEN_CLIENT_TOKENS:
                if token in content:
                    errors.append(f"[SECRET-LEAK] {path.relative_to(ROOT)}: forbidden token {token}")

    for path in iter_source_files():
        content = path.read_text(encoding="utf-8")
        for label, pattern in LIVE_SECRET_PATTERNS:
            if pattern.search(content):
                errors.append(f"[SECRET-LEAK] {path.relative_to(ROOT)}: detected {label}")
    return errors


def check_skills_doctor() -> list[str]:
    errors: list[str] = []
    agents_skills = ROOT / ".agents" / "skills"
    claude_skills = ROOT / ".claude" / "skills"
    if not agents_skills.exists():
        return ["[SKILLS-DOCTOR] Missing .agents/skills directory"]

    skill_dirs = sorted(p for p in agents_skills.iterdir() if p.is_dir())
    if not skill_dirs:
        return ["[SKILLS-DOCTOR] No skills found under .agents/skills"]

    seen_names: set[str] = set()
    for skill_dir in skill_dirs:
        skill_md = skill_dir / "SKILL.md"
        if not skill_md.exists():
            errors.append(f"[SKILLS-DOCTOR] Missing SKILL.md in {skill_dir.name}")
            continue
        lines = skill_md.read_text(encoding="utf-8").splitlines()
        text = "\n".join(lines)
        if len(lines) > MAX_SKILL_LINES:
            errors.append(f"[SKILLS-DOCTOR] {skill_dir.name}/SKILL.md too long ({len(lines)} > {MAX_SKILL_LINES} lines)")
        if not text.startswith("---\n") or "name:" not in text[:300] or "description:" not in text[:500]:
            errors.append(f"[SKILLS-DOCTOR] Invalid YAML frontmatter in {skill_dir.name}/SKILL.md")
        name_match = re.search(r"^name:\s*([a-z0-9_-]+)\s*$", text[:300], re.MULTILINE)
        if not name_match or name_match.group(1) != skill_dir.name:
            errors.append(f"[SKILLS-DOCTOR] Frontmatter name mismatch in {skill_dir.name}/SKILL.md")
        elif name_match.group(1) in seen_names:
            errors.append(f"[SKILLS-DOCTOR] Duplicate skill name: {name_match.group(1)}")
        else:
            seen_names.add(name_match.group(1))

        mirror = claude_skills / skill_dir.name
        if not mirror.exists() or not mirror.is_symlink():
            errors.append(f"[SKILLS-DOCTOR] Missing .claude/skills/{skill_dir.name} symlink")
        elif mirror.resolve() != skill_dir.resolve():
            errors.append(f"[SKILLS-DOCTOR] Broken/mismatched symlink .claude/skills/{skill_dir.name}")

    if claude_skills.exists():
        for entry in sorted(claude_skills.iterdir()):
            if entry.is_symlink() and not entry.exists():
                errors.append(f"[SKILLS-DOCTOR] Broken symlink in .claude/skills/{entry.name}")
    return errors


def main() -> int:
    len_errors, warnings = check_file_lengths()
    errors = [
        *len_errors,
        *check_secrets_and_env(),
        *check_skills_doctor(),
    ]
    if errors:
        print("PulsePO repo guard FAILED:")
        for err in errors:
            print(f"  - {err}")
        return 1

    files_checked = len(iter_source_files())
    skills_count = sum(1 for p in (ROOT / ".agents" / "skills").iterdir() if p.is_dir())
    print(
        f"PulsePO repo guard PASSED ({files_checked} source files <= {MAX_LINES} lines, "
        f"0 secret leaks, {skills_count} skills verified by skills-doctor)."
    )
    for warn in warnings:
        print(f"  ! {warn}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
