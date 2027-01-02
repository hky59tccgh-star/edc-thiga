"""PulsePO Gitflow guard (`main`-only trunk workflow).

Rules:
- `main` is the only durable branch. Never push directly to `main`.
- Every fix or feature lives on a temporary branch `claude/<topic>`, `codex/<topic>`,
  or `opencode/<topic>` created directly from `origin/main`.
- Always rebase on `origin/main` (at least twice a day, <= 12h lag), never merge.
- Return to `main` exclusively via Pull Request.
"""

from __future__ import annotations

import os
import stat
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

MAIN = "main"
REMOTE_MAIN = "origin/main"
MAX_HOURS_BEHIND = 12
TOPIC_CHARS = frozenset("abcdefghijklmnopqrstuvwxyz0123456789-")
BRANCH_PREFIXES = ("claude/", "codex/", "opencode/")
FORBIDDEN_DURABLE = frozenset({"develop", "development", "dev", "master", "staging", "production"})
FORBIDDEN_PREFIXES = ("release/", "hotfix/", "feature/", "support/")
HOOK_MARKER = "# pulsepo-gitflow pre-push hook, installed by make git-install"
ZERO_SHA = "0" * 40


@dataclass(frozen=True)
class BranchFacts:
    name: str
    behind: int
    hours_behind: float
    ahead: int
    merge_commits: tuple[str, ...]
    shares_base_with: tuple[str, ...]


@dataclass(frozen=True)
class MainFacts:
    direct_commits: tuple[str, ...]
    conflict_markers: tuple[str, ...]
    skills_not_symlinked: tuple[str, ...]
    forbidden_branches: tuple[str, ...]


@dataclass(frozen=True)
class Finding:
    level: str  # "error" | "warning"
    message: str


def is_valid_topic(value: str) -> bool:
    return (
        len(value) > 0
        and all(ch in TOPIC_CHARS for ch in value)
        and not value.startswith("-")
        and not value.endswith("-")
        and "--" not in value
    )


def branch_name_problem(name: str) -> str | None:
    if name == MAIN:
        return None
    if name in FORBIDDEN_DURABLE or any(name.startswith(p) for p in FORBIDDEN_PREFIXES):
        return (
            f'"{name}" is a long-lived Gitflow branch; this repository uses `main` only. '
            "Move the work to claude/<topic>, codex/<topic>, or opencode/<topic> created from origin/main."
        )
    prefix = next((p for p in BRANCH_PREFIXES if name.startswith(p)), None)
    if prefix is None or not is_valid_topic(name[len(prefix) :]):
        return (
            f'"{name}" is not a valid temporary branch name: use claude/<topic>, '
            "codex/<topic>, or opencode/<topic> (lowercase hyphenated topic, no extra '/')."
        )
    return None


def branch_findings(facts: BranchFacts, *, strict: bool) -> list[Finding]:
    if facts.name == MAIN:
        return []
    findings: list[Finding] = []
    name_problem = branch_name_problem(facts.name)
    if name_problem:
        findings.append(Finding("error", name_problem))
    if facts.merge_commits:
        merges = ", ".join(facts.merge_commits)
        findings.append(
            Finding(
                "error",
                f'"{facts.name}" contains merge commits ({merges}): never merge a branch into another. '
                "Rebase on origin/main or recreate from origin/main and cherry-pick own commits.",
            )
        )
    if facts.shares_base_with:
        shared = ", ".join(facts.shares_base_with)
        findings.append(
            Finding(
                "error",
                f'"{facts.name}" shares its first commit with {shared}: branches must be created from origin/main only.',
            )
        )
    if facts.behind > 0:
        late = facts.hours_behind > MAX_HOURS_BEHIND
        suffix = f" (more than {MAX_HOURS_BEHIND}h: twice-a-day rebase missed)" if late else ""
        msg = (
            f'"{facts.name}" is {facts.behind} commit(s) behind {REMOTE_MAIN} for '
            f"{int(facts.hours_behind)}h{suffix}: run `git fetch origin main && git rebase origin/main`."
        )
        findings.append(Finding("error" if (strict or late) else "warning", msg))
    if facts.ahead == 0 and not strict:
        findings.append(
            Finding("warning", f'"{facts.name}" has no commit beyond {REMOTE_MAIN}: delete it if already merged.')
        )
    return findings


def came_from_pull_request(subject: str) -> bool:
    if subject.startswith("Merge pull request #"):
        tail = subject.removeprefix("Merge pull request #").split(" ", maxsplit=1)[0]
        return tail.isdigit()
    trimmed = subject.strip()
    idx = trimmed.rfind("(#")
    return trimmed.endswith(")") and idx >= 0 and trimmed[idx + 2 : -1].isdigit()


def main_findings(facts: MainFacts) -> list[Finding]:
    findings: list[Finding] = []
    for commit in facts.direct_commits:
        findings.append(Finding("warning", f"main commit outside PR history: {commit}"))
    for loc in facts.conflict_markers:
        findings.append(Finding("error", f"Conflict marker left on main at {loc}."))
    for skill in facts.skills_not_symlinked:
        findings.append(Finding("error", f".claude/skills/{skill} is not a symlink to .agents/skills/{skill}."))
    for branch in facts.forbidden_branches:
        findings.append(Finding("error", f'Remote branch "{branch}" is forbidden; `main` is the only durable branch.'))
    return findings


def pre_push_hook() -> str:
    return "\n".join(
        [
            "#!/bin/sh",
            HOOK_MARKER,
            f"zero={ZERO_SHA}",
            "while read -r local_ref local_sha remote_ref remote_sha; do",
            '  case "$remote_ref" in refs/heads/*) ;; *) continue ;; esac',
            "  branch=${remote_ref#refs/heads/}",
            f'  if [ "$branch" = "{MAIN}" ]; then',
            '    echo "x pulsepo-gitflow: never push or delete main; open a PR from claude/, codex/, or opencode/." >&2',
            "    exit 1",
            "  fi",
            '  [ "$local_sha" = "$zero" ] && continue',
            '  if [ -f scripts/git_main.py ]; then',
            '    GIT_MAIN_BRANCH="$branch" GIT_MAIN_REF="$local_sha" python3 scripts/git_main.py check --no-fetch || exit 1',
            "  fi",
            "done",
            "",
        ]
    )


def install_plan(existing: str | None) -> str:
    if existing is None:
        return "write"
    if existing == pre_push_hook():
        return "unchanged"
    return "write" if HOOK_MARKER in existing else "refuse"


def _git(args: list[str], *, check: bool = True) -> str:
    proc = subprocess.run(["git", *args], capture_output=True, text=True, check=False)
    if check and proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or f"git {' '.join(args)} failed")
    return proc.stdout.strip()


def _lines(text: str) -> list[str]:
    return [line for line in text.splitlines() if line]


def _remote_branches() -> list[str]:
    refs = _lines(_git(["branch", "-r", "--format=%(refname:short)"]))
    return [r for r in refs if r.startswith("origin/") and r not in {"origin/HEAD", "origin", REMOTE_MAIN}]


def _verify_commit(ref: str) -> str:
    """Fail closed if a ref is missing, invalid, or attempts git option injection."""
    proc = subprocess.run(
        ["git", "rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}"],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        raise ValueError(f'Missing or invalid git commit ref "{ref}": run `git fetch origin main`.')
    return proc.stdout.strip()


def collect_branch_facts(name: str, ref: str, other_refs: list[str]) -> BranchFacts:
    base_sha = _verify_commit(REMOTE_MAIN)
    head_sha = _verify_commit(ref)
    behind_ts = _lines(
        _git(["rev-list", "--reverse", "--format=%ct", "--no-commit-header", f"{head_sha}..{base_sha}"])
    )
    oldest = min(float(ts) for ts in behind_ts) if behind_ts else None
    own = _lines(_git(["rev-list", "--reverse", f"{base_sha}..{head_sha}"]))
    containing = (
        _lines(_git(["branch", "-r", "--format=%(refname:short)", "--contains", own[0]], check=False)) if own else []
    )
    merges = tuple(_lines(_git(["rev-list", "--merges", "--abbrev-commit", f"{base_sha}..{head_sha}"])))
    shared = tuple(other for other in containing if other != ref and other in other_refs)
    return BranchFacts(
        name=name,
        behind=len(behind_ts),
        hours_behind=0.0 if oldest is None else max(0.0, (time.time() - oldest) / 3600.0),
        ahead=len(own),
        merge_commits=merges,
        shares_base_with=shared,
    )


def collect_main_facts(depth: int, branches: list[str]) -> MainFacts:
    base_sha = _verify_commit(REMOTE_MAIN)
    commits = _lines(_git(["log", "--first-parent", f"-{depth}", "--format=%h %s", base_sha]))
    direct = tuple(c for c in commits if not came_from_pull_request(c.partition(" ")[2]))
    grep_raw = _lines(
        _git(
            [
                "grep",
                "-n",
                "-I",
                "-F",
                "-e",
                "<<<<<<< ",
                "-e",
                ">>>>>>> ",
                "-e",
                "=======",
                REMOTE_MAIN,
                "--",
                ".",
                ":!*.md",
                ":!*.html",
            ],
            check=False,
        )
    )
    markers: list[str] = []
    for line in grep_raw:
        stripped = line.removeprefix(f"{REMOTE_MAIN}:")
        parts = stripped.split(":", maxsplit=2)
        if len(parts) == 3 and (
            parts[2].startswith(("<<<<<<< ", ">>>>>>> ")) or parts[2] == "======="
        ):
            markers.append(f"{parts[0]}:{parts[1]}")
    skill_entries = _lines(_git(["ls-tree", REMOTE_MAIN, ".claude/skills/"], check=False))
    bad_skills = tuple(
        Path(entry.split("\t", maxsplit=1)[1]).name
        for entry in skill_entries
        if not entry.startswith("120000 ") and "\t" in entry
    )
    forbidden = tuple(
        ref.removeprefix("origin/")
        for ref in branches
        if ref.removeprefix("origin/") in FORBIDDEN_DURABLE
        or any(ref.removeprefix("origin/").startswith(p) for p in FORBIDDEN_PREFIXES)
    )
    return MainFacts(direct, tuple(markers), bad_skills, forbidden)


def _report(title: str, findings: list[Finding]) -> int:
    print(f"\n{title}")
    if not findings:
        print("  ok: healthy")
    for finding in findings:
        prefix = "x" if finding.level == "error" else "!"
        print(f"  {prefix} {finding.message}")
    return sum(1 for f in findings if f.level == "error")


def cmd_check() -> int:
    name = os.environ.get("GIT_MAIN_BRANCH") or _git(["rev-parse", "--abbrev-ref", "HEAD"])
    ref = os.environ.get("GIT_MAIN_REF") or "HEAD"
    branches = _remote_branches()
    try:
        facts = collect_branch_facts(name, ref, [r for r in branches if r != f"origin/{name}"])
    except ValueError as exc:
        print(f"x pulsepo-gitflow check failed: {exc}", file=sys.stderr)
        return 1
    findings = branch_findings(facts, strict=True)
    errors = _report(f"pulsepo-gitflow check: {name}", findings)
    if errors == 0:
        print(f"\nok: {name} is created from main, rebased on origin/main, without merge commits.")
    return 1 if errors else 0


def cmd_doctor() -> int:
    branches = _remote_branches()
    try:
        m_facts = collect_main_facts(25, branches)
    except ValueError as exc:
        print(f"x pulsepo-gitflow doctor failed: {exc}", file=sys.stderr)
        return 1
    errors = _report("main", main_findings(m_facts))
    for ref in branches:
        branch_name = ref.removeprefix("origin/")
        facts = collect_branch_facts(branch_name, ref, [r for r in branches if r != ref])
        errors += _report(ref, branch_findings(facts, strict=False))
    print("\nok: main and branches are healthy." if errors == 0 else f"\nx: {errors} problem(s) to fix.")
    return 1 if errors else 0


def cmd_install() -> int:
    hook = Path(_git(["rev-parse", "--git-path", "hooks/pre-push"])).resolve()
    existing = hook.read_text(encoding="utf-8") if hook.exists() else None
    plan = install_plan(existing)
    if plan == "refuse":
        print(f"x {hook} exists and is not the pulsepo-gitflow hook; refusing to overwrite.", file=sys.stderr)
        return 1
    if plan == "write":
        hook.parent.mkdir(parents=True, exist_ok=True)
        hook.write_text(pre_push_hook(), encoding="utf-8")
    hook.chmod(hook.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    status = "installed" if plan == "write" else "already installed"
    print(f"ok: pre-push hook {status} at {hook}.")
    return 0


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    command = args[0] if args else "check"
    if command not in {"check", "doctor", "install"}:
        print(
            f"x Unknown command '{command}'. Usage: python3 scripts/git_main.py [check|doctor|install] [--no-fetch]",
            file=sys.stderr,
        )
        return 2
    flags = set(args[1:])
    if command == "install":
        return cmd_install()
    if "--no-fetch" not in flags:
        proc = subprocess.run(["git", "fetch", "--quiet", "--prune", "origin"], check=False)
        if proc.returncode != 0:
            print("! git fetch origin failed: checking against local origin/* refs.")
    if command == "doctor":
        return cmd_doctor()
    return cmd_check()


if __name__ == "__main__":
    raise SystemExit(main())
