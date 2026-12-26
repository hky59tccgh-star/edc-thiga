"""SQLite + FTS5 repository for PulsePO feedbacks, features, stories, and memory."""

from __future__ import annotations

import json
import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from pulsepo.domain.models import (
    FeatureCandidate,
    FeedbackItem,
    MemoryConstraint,
    MemoryProposal,
    StrategyPreset,
    UserStory,
)
from pulsepo.providers.decision_client import DecisionClient

REPO_ROOT = Path(__file__).resolve().parents[4]
DEFAULT_DB_PATH = REPO_ROOT / "data" / "pulsepo.db"
DEFAULT_DEMO_PATH = REPO_ROOT / "data" / "demo_dataset.json"


class PulsePORepository:
    """Clean, zero-exotic-dependency SQLite + FTS5 repository."""

    def __init__(
        self,
        db_path: Path | str | None = None,
        demo_path: Path | str | None = None,
    ) -> None:
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.demo_path = Path(demo_path) if demo_path else DEFAULT_DEMO_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def connect(self) -> Iterator[sqlite3.Connection]:
        return self._connect()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS feedbacks (
                    id TEXT PRIMARY KEY,
                    channel TEXT NOT NULL,
                    language TEXT NOT NULL,
                    segment TEXT NOT NULL,
                    arr_eur INTEGER NOT NULL,
                    company TEXT NOT NULL,
                    author_role TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    text TEXT NOT NULL,
                    theme TEXT NOT NULL,
                    urgency TEXT NOT NULL,
                    sentiment_score REAL NOT NULL,
                    churn_risk INTEGER NOT NULL,
                    is_injection INTEGER NOT NULL,
                    injection_score REAL NOT NULL,
                    injection_reason TEXT,
                    quarantined INTEGER NOT NULL,
                    decision_confidence REAL NOT NULL,
                    route_tier TEXT NOT NULL
                );

                CREATE VIRTUAL TABLE IF NOT EXISTS feedbacks_fts USING fts5(
                    feedback_id UNINDEXED,
                    company,
                    theme,
                    text
                );

                CREATE TABLE IF NOT EXISTS features (
                    id TEXT PRIMARY KEY,
                    payload TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS stories (
                    id TEXT PRIMARY KEY,
                    feature_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    payload TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS memory_constraints (
                    id TEXT PRIMARY KEY,
                    tier TEXT NOT NULL,
                    scope TEXT NOT NULL,
                    title TEXT NOT NULL,
                    rule TEXT NOT NULL,
                    source TEXT NOT NULL,
                    confirmed INTEGER NOT NULL,
                    active INTEGER NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS memory_proposals (
                    id TEXT PRIMARY KEY,
                    tier TEXT NOT NULL,
                    scope TEXT NOT NULL,
                    title TEXT NOT NULL,
                    rule TEXT NOT NULL,
                    rationale TEXT NOT NULL,
                    source_prompt TEXT NOT NULL,
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS app_state (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS po_feedback_events (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    target_type TEXT NOT NULL,
                    target_id TEXT NOT NULL,
                    signal_type TEXT NOT NULL,
                    rating TEXT NOT NULL,
                    reason_tag TEXT NOT NULL,
                    draft_ai TEXT,
                    accepted_po TEXT,
                    pii_redacted INTEGER NOT NULL DEFAULT 0
                );
                """
            )

    def ensure_seeded(self, decision_client: DecisionClient) -> int:
        """Auto-seed SQLite DB from demo_dataset.json if empty."""
        if self.count_feedbacks() > 0:
            return self.count_feedbacks()
        return self.reset_demo(decision_client)

    def reset_demo(self, decision_client: DecisionClient) -> int:
        """Clear all tables and re-seed cleanly from data/demo_dataset.json."""
        if not self.demo_path.exists():
            raise FileNotFoundError(f"Demo dataset introuvable : {self.demo_path}")
        raw = json.loads(self.demo_path.read_text(encoding="utf-8"))

        with self._connect() as conn:
            conn.executescript(
                """
                DELETE FROM feedbacks;
                DELETE FROM feedbacks_fts;
                DELETE FROM features;
                DELETE FROM stories;
                DELETE FROM memory_constraints;
                DELETE FROM memory_proposals;
                DELETE FROM app_state;
                DELETE FROM po_feedback_events;
                """
            )

        self.set_active_strategy("balanced")

        for item in raw.get("feedbacks", []):
            ev = decision_client.evaluate_feedback(
                str(item["text"]),
                {"segment": item["segment"], "arr_eur": item["arr_eur"]},
                mode="offline",
            )
            fb = FeedbackItem(
                id=str(item["id"]),
                channel=item["channel"],
                language=item["language"],
                segment=item["segment"],
                arr_eur=int(item["arr_eur"]),
                company=str(item["company"]),
                author_role=str(item["author_role"]),
                created_at=str(item["created_at"]),
                text=str(item["text"]),
                theme=ev.theme if ev.theme != "unknown" else str(item.get("seed_theme", "unknown")),
                urgency=ev.urgency,
                sentiment_score=ev.sentiment_score,
                churn_risk=ev.churn_risk,
                is_injection=ev.is_injection,
                injection_score=ev.injection_score,
                injection_reason=ev.injection_reason,
                quarantined=ev.is_injection,
                decision_confidence=ev.theme_confidence,
                route_tier=(
                    "tier0_det"
                    if ev.is_injection
                    else ("tier2_llm_recursive" if ev.recommended_route == "tier2_escalate_po" else "tier1_decision_slm")
                ),
            )
            self.upsert_feedback(fb)

        for feat_raw in raw.get("features", []):
            feat = FeatureCandidate(**feat_raw)
            self.upsert_feature(feat)

        for mem_raw in raw.get("memory_constraints", []):
            mem = MemoryConstraint(**mem_raw)
            self.upsert_memory_constraint(mem)

        return self.count_feedbacks()

    # --- App State ---
    def get_active_strategy(self) -> StrategyPreset:
        with self._connect() as conn:
            row = conn.execute("SELECT value FROM app_state WHERE key = 'active_strategy'").fetchone()
        val = str(row["value"]) if row else "balanced"
        if val in {"balanced", "enterprise_retention", "plg_growth", "stability_debt"}:
            return val  # type: ignore[return-value]
        return "balanced"

    def set_active_strategy(self, strategy: StrategyPreset) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO app_state (key, value) VALUES ('active_strategy', ?)",
                (strategy,),
            )

    # --- Feedbacks + FTS5 ---
    def count_feedbacks(self) -> int:
        with self._connect() as conn:
            row = conn.execute("SELECT COUNT(*) AS c FROM feedbacks").fetchone()
            return int(row["c"]) if row else 0

    def next_feedback_id(self) -> str:
        with self._connect() as conn:
            rows = conn.execute("SELECT id FROM feedbacks").fetchall()
        nums = [
            int(m.group(1))
            for r in rows
            if (m := re.search(r"FB-(\d+)", str(r["id"])))
        ]
        return f"FB-{(max(nums, default=0) + 1):03d}"

    def upsert_feedback(self, fb: FeedbackItem) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO feedbacks (
                    id, channel, language, segment, arr_eur, company, author_role,
                    created_at, text, theme, urgency, sentiment_score, churn_risk,
                    is_injection, injection_score, injection_reason, quarantined,
                    decision_confidence, route_tier
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fb.id, fb.channel, fb.language, fb.segment, fb.arr_eur, fb.company,
                    fb.author_role, fb.created_at, fb.text, fb.theme, fb.urgency,
                    fb.sentiment_score, int(fb.churn_risk), int(fb.is_injection),
                    fb.injection_score, fb.injection_reason, int(fb.quarantined),
                    fb.decision_confidence, fb.route_tier,
                ),
            )
            conn.execute("DELETE FROM feedbacks_fts WHERE feedback_id = ?", (fb.id,))
            conn.execute(
                "INSERT INTO feedbacks_fts (feedback_id, company, theme, text) VALUES (?, ?, ?, ?)",
                (fb.id, fb.company, fb.theme, fb.text),
            )

    @staticmethod
    def _row_to_feedback(row: sqlite3.Row) -> FeedbackItem:
        return FeedbackItem(
            id=str(row["id"]),
            channel=row["channel"],
            language=row["language"],
            segment=row["segment"],
            arr_eur=int(row["arr_eur"]),
            company=str(row["company"]),
            author_role=str(row["author_role"]),
            created_at=str(row["created_at"]),
            text=str(row["text"]),
            theme=str(row["theme"]),
            urgency=row["urgency"],
            sentiment_score=float(row["sentiment_score"]),
            churn_risk=bool(row["churn_risk"]),
            is_injection=bool(row["is_injection"]),
            injection_score=float(row["injection_score"]),
            injection_reason=row["injection_reason"],
            quarantined=bool(row["quarantined"]),
            decision_confidence=float(row["decision_confidence"]),
            route_tier=row["route_tier"],
        )

    def list_feedbacks(self, include_quarantined: bool = True) -> list[FeedbackItem]:
        query = "SELECT * FROM feedbacks"
        if not include_quarantined:
            query += " WHERE quarantined = 0"
        query += " ORDER BY created_at DESC, id DESC"
        with self._connect() as conn:
            rows = conn.execute(query).fetchall()
        return [self._row_to_feedback(r) for r in rows]

    def release_quarantine(self, feedback_id: str) -> FeedbackItem | None:
        """Manually release a quarantined feedback after explicit PO confirmation (PO-I09)."""
        reason = "Levée manuelle PO (confirmée)"
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM feedbacks WHERE id = ?", (feedback_id,)).fetchone()
            if not row:
                return None
            conn.execute(
                "UPDATE feedbacks SET quarantined = 0, is_injection = 0, injection_reason = ? WHERE id = ?",
                (reason, feedback_id),
            )
            exists = conn.execute(
                "SELECT 1 FROM feedbacks_fts WHERE feedback_id = ? LIMIT 1", (feedback_id,)
            ).fetchone()
            if not exists:
                conn.execute(
                    "INSERT INTO feedbacks_fts (feedback_id, company, theme, text) VALUES (?, ?, ?, ?)",
                    (feedback_id, str(row["company"]), str(row["theme"]), str(row["text"])),
                )
            updated = conn.execute("SELECT * FROM feedbacks WHERE id = ?", (feedback_id,)).fetchone()
        return self._row_to_feedback(updated) if updated else None

    _STOPWORDS = frozenset({
        "les", "des", "une", "est", "sont", "pour", "dans", "sur", "par", "avec",
        "qui", "que", "quoi", "quel", "quelle", "quels", "quelles", "notre", "nos",
        "vous", "nous", "mais", "plus", "cette", "cet", "ces", "aux", "pas", "tout",
        "tous", "toutes", "comment", "combien", "peut", "faut", "être", "avoir",
        "the", "and", "for", "with", "from", "that", "this", "what", "how", "are",
        "our", "can", "about", "when", "where", "why", "will", "should", "would",
    })

    def search_feedbacks_fts(
        self,
        query: str,
        limit: int = 8,
        include_quarantined: bool = False,
    ) -> list[FeedbackItem]:
        """Safe FTS5 lexical retrieval (OR-joined content tokens) excluding quarantined by default."""
        raw_tokens = re.findall(r"[a-zA-Z0-9àâçéèêëîïôûùüÿñæœ]{3,}", query.lower())
        tokens = [t for t in raw_tokens if t not in self._STOPWORDS]
        if not tokens:
            return []
        fts_query = " OR ".join(f'"{t}"' for t in tokens[:10])
        sql = """
            SELECT f.*
            FROM feedbacks_fts fts
            JOIN feedbacks f ON f.id = fts.feedback_id
            WHERE feedbacks_fts MATCH ?
        """
        if not include_quarantined:
            sql += " AND f.quarantined = 0"
        sql += " ORDER BY bm25(feedbacks_fts) LIMIT ?"
        try:
            with self._connect() as conn:
                rows = conn.execute(sql, (fts_query, limit)).fetchall()
            return [self._row_to_feedback(r) for r in rows]
        except sqlite3.OperationalError:
            return []

    # --- Features ---
    def upsert_feature(self, feature: FeatureCandidate) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO features (id, payload) VALUES (?, ?)",
                (feature.id, feature.model_dump_json()),
            )

    def save_features(self, features: list[FeatureCandidate]) -> None:
        with self._connect() as conn:
            for feat in features:
                conn.execute(
                    "INSERT OR REPLACE INTO features (id, payload) VALUES (?, ?)",
                    (feat.id, feat.model_dump_json()),
                )

    def list_features(self) -> list[FeatureCandidate]:
        with self._connect() as conn:
            rows = conn.execute("SELECT payload FROM features ORDER BY id ASC").fetchall()
        feats = [FeatureCandidate.model_validate_json(str(r["payload"])) for r in rows]
        return sorted(feats, key=lambda f: (f.rank if f.rank > 0 else 999, f.id))

    def get_feature(self, feature_id: str) -> FeatureCandidate | None:
        with self._connect() as conn:
            row = conn.execute("SELECT payload FROM features WHERE id = ?", (feature_id,)).fetchone()
        return FeatureCandidate.model_validate_json(str(row["payload"])) if row else None

    # --- Stories ---
    def save_story(self, story: UserStory) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO stories (id, feature_id, created_at, payload) VALUES (?, ?, ?, ?)",
                (story.id, story.feature_id, story.created_at, story.model_dump_json()),
            )

    def list_stories(self) -> list[UserStory]:
        with self._connect() as conn:
            rows = conn.execute("SELECT payload FROM stories ORDER BY created_at DESC").fetchall()
        return [UserStory.model_validate_json(str(r["payload"])) for r in rows]

    def get_story(self, story_id: str) -> UserStory | None:
        with self._connect() as conn:
            row = conn.execute("SELECT payload FROM stories WHERE id = ?", (story_id,)).fetchone()
        return UserStory.model_validate_json(str(row["payload"])) if row else None

    # --- Product Memory Constraints & Proposals ---
    def upsert_memory_constraint(self, mem: MemoryConstraint) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO memory_constraints (
                    id, tier, scope, title, rule, source, confirmed, active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mem.id, mem.tier, mem.scope, mem.title, mem.rule,
                    mem.source, int(mem.confirmed), int(mem.active), mem.created_at,
                ),
            )

    def list_memory_constraints(self, active_only: bool = True) -> list[MemoryConstraint]:
        sql = "SELECT * FROM memory_constraints"
        if active_only:
            sql += " WHERE active = 1"
        sql += " ORDER BY created_at DESC"
        with self._connect() as conn:
            rows = conn.execute(sql).fetchall()
        return [
            MemoryConstraint(
                id=str(r["id"]),
                tier=r["tier"],
                scope=r["scope"],
                title=str(r["title"]),
                rule=str(r["rule"]),
                source=str(r["source"]),
                confirmed=bool(r["confirmed"]),
                active=bool(r["active"]),
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]

    def tombstone_memory_constraint(self, constraint_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute(
                "UPDATE memory_constraints SET active = 0 WHERE id = ? AND active = 1",
                (constraint_id,),
            )
            return cur.rowcount > 0

    def save_memory_proposal(self, prop: MemoryProposal) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO memory_proposals (
                    id, tier, scope, title, rule, rationale, source_prompt, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    prop.id, prop.tier, prop.scope, prop.title, prop.rule,
                    prop.rationale, prop.source_prompt, prop.status, prop.created_at,
                ),
            )

    @staticmethod
    def _row_to_proposal(row: sqlite3.Row) -> MemoryProposal:
        return MemoryProposal(
            id=str(row["id"]),
            tier=row["tier"],
            scope=row["scope"],
            title=str(row["title"]),
            rule=str(row["rule"]),
            rationale=str(row["rationale"]),
            source_prompt=str(row["source_prompt"]),
            status=row["status"],
            created_at=str(row["created_at"]),
        )

    def get_memory_proposal(self, proposal_id: str) -> MemoryProposal | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM memory_proposals WHERE id = ?", (proposal_id,)
            ).fetchone()
        return self._row_to_proposal(row) if row else None

    def list_memory_proposals(self, pending_only: bool = False) -> list[MemoryProposal]:
        sql = "SELECT * FROM memory_proposals"
        if pending_only:
            sql += " WHERE status = 'pending'"
        sql += " ORDER BY created_at DESC"
        with self._connect() as conn:
            rows = conn.execute(sql).fetchall()
        return [self._row_to_proposal(r) for r in rows]
