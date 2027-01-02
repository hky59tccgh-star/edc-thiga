from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("git_main", ROOT / "scripts" / "git_main.py")
assert SPEC is not None and SPEC.loader is not None
git_main = importlib.util.module_from_spec(SPEC)
sys.modules["git_main"] = git_main
SPEC.loader.exec_module(git_main)


def test_branch_name_policy_enforces_main_only_prefixes() -> None:
    assert git_main.branch_name_problem("main") is None
    assert git_main.branch_name_problem("feat/export-slides-pdf") is None
    assert git_main.branch_name_problem("fix/rice-guard") is None
    assert git_main.branch_name_problem("feat/interactive-tutorial-tour") is None

    for forbidden in ("develop", "staging", "release/v2", "hotfix/urgent", "feature/foo"):
        err = git_main.branch_name_problem(forbidden)
        assert err is not None and "long-lived" in err

    for malformed in (
        "claude/export-slides-pdf",
        "codex/fix-rice-guard",
        "opencode/add-finops",
        "feat/UpperCase",
        "feat/nested/topic",
        "random-branch",
        "fix/-bad",
    ):
        assert git_main.branch_name_problem(malformed) is not None


def test_branch_findings_block_merges_stacking_and_stale_rebase() -> None:
    clean = git_main.BranchFacts("feat/clean-pr", 0, 0.0, 2, (), ())
    assert git_main.branch_findings(clean, strict=True) == []

    dirty = git_main.BranchFacts(
        name="fix/dirty-pr",
        behind=3,
        hours_behind=15.0,
        ahead=2,
        merge_commits=("abc1234",),
        shares_base_with=("origin/feat/other",),
    )
    findings = git_main.branch_findings(dirty, strict=True)
    assert [f.level for f in findings] == ["error", "error", "error"]

    recent_lag = git_main.BranchFacts("feat/lag-pr", 1, 2.0, 1, (), ())
    assert git_main.branch_findings(recent_lag, strict=False)[0].level == "warning"
    assert git_main.branch_findings(recent_lag, strict=True)[0].level == "error"


def test_main_findings_and_fail_closed_ref_verification() -> None:
    findings = git_main.main_findings(
        git_main.MainFacts(
            direct_commits=("abc1234 direct",),
            conflict_markers=("client/src/App.tsx:10",),
            skills_not_symlinked=("pulsepo-gitflow",),
            forbidden_branches=("develop",),
        )
    )
    assert [f.level for f in findings] == ["warning", "error", "error", "error"]

    with pytest.raises(ValueError, match="Missing or invalid git commit ref"):
        git_main._verify_commit("--all")

    assert git_main.main(["unknown-cmd"]) == 2


def test_pr_commit_detection_and_hook_blocks_main_deletion() -> None:
    assert git_main.came_from_pull_request("Merge pull request #12 from hky59tccgh-star/feat/slides")
    assert git_main.came_from_pull_request("docs(slides): export 11-slide PDF deck (#12)")
    assert not git_main.came_from_pull_request("feat: direct commit without pr")

    hook = git_main.pre_push_hook()
    assert hook.index('if [ "$branch" = "main" ]') < hook.index('[ "$local_sha" = "$zero" ] && continue')

    assert git_main.install_plan(None) == "write"
    assert git_main.install_plan(hook) == "unchanged"
    assert git_main.install_plan(f"#!/bin/sh\n{git_main.HOOK_MARKER}\nold") == "write"
    assert git_main.install_plan("#!/bin/sh\necho custom hook") == "refuse"
