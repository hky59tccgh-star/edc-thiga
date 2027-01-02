from __future__ import annotations

import os
from typing import Any, Literal

from pulsepo.api.routes import ServiceContainer
from pulsepo.domain.models import FeedbackCreateRequest, StoryGenerateRequest
from pulsepo.services.ingestion import compute_distinct_at_risk_arr

InboundConnector = Literal["zendesk", "intercom", "slack"]
OutboundConnector = Literal["jira", "linear", "slack_digest"]


def list_connector_catalog() -> list[dict[str, Any]]:
    return [
        {
            "id": "zendesk",
            "name": "Zendesk Support",
            "direction": "inbound",
            "category": "Tickets Support",
            "configured": bool(os.getenv("ZENDESK_WEBHOOK_SECRET", "").strip()),
            "mode": "live" if os.getenv("ZENDESK_WEBHOOK_SECRET", "").strip() else "sandbox_ready",
            "guardrail": "Layer 0 Anti-Injection (PO-I07) + System-1 Triage",
            "endpoint": "POST /api/connectors/ingest-webhook",
        },
        {
            "id": "intercom",
            "name": "Intercom Inbox",
            "direction": "inbound",
            "category": "Conversations In-App",
            "configured": bool(os.getenv("INTERCOM_WEBHOOK_SECRET", "").strip()),
            "mode": "live" if os.getenv("INTERCOM_WEBHOOK_SECRET", "").strip() else "sandbox_ready",
            "guardrail": "Layer 0 Anti-Injection (PO-I07) + Clustering RRF",
            "endpoint": "POST /api/connectors/ingest-webhook",
        },
        {
            "id": "slack",
            "name": "Slack (#product-feedback)",
            "direction": "bidirectional",
            "category": "Feedbacks & Digest Équipe",
            "configured": bool(os.getenv("SLACK_WEBHOOK_URL", "").strip()),
            "mode": "live" if os.getenv("SLACK_WEBHOOK_URL", "").strip() else "dry_run_ready",
            "guardrail": "Layer 0 entrants + Block Kit digest sortant",
            "endpoint": "POST /api/connectors/export",
        },
        {
            "id": "jira",
            "name": "Jira Cloud (REST API v3)",
            "direction": "outbound",
            "category": "Delivery / Backlog",
            "configured": bool(os.getenv("JIRA_API_TOKEN", "").strip()),
            "mode": "live" if os.getenv("JIRA_API_TOKEN", "").strip() else "dry_run_draft",
            "guardrail": "Draft-Only · Confirmation PO explicite (PO-I09)",
            "endpoint": "POST /api/connectors/export",
        },
        {
            "id": "linear",
            "name": "Linear (GraphQL API)",
            "direction": "outbound",
            "category": "Delivery / Issues",
            "configured": bool(os.getenv("LINEAR_API_KEY", "").strip()),
            "mode": "live" if os.getenv("LINEAR_API_KEY", "").strip() else "dry_run_draft",
            "guardrail": "Draft-Only · Confirmation PO explicite (PO-I09)",
            "endpoint": "POST /api/connectors/export",
        },
    ]


def normalize_inbound_webhook(source: InboundConnector, payload: dict[str, Any]) -> FeedbackCreateRequest:
    if source == "zendesk":
        ticket = payload.get("ticket") if isinstance(payload.get("ticket"), dict) else payload
        subject = str(ticket.get("subject", "")).strip()
        desc = str(ticket.get("description", ticket.get("text", ""))).strip()
        combined = f"{subject} — {desc}".strip(" —") if subject else desc
        return FeedbackCreateRequest(
            channel="support_ticket",
            company=str(ticket.get("organization", payload.get("company", "Client Zendesk"))),
            author_role=str(ticket.get("requester_role", "Support Requester (Zendesk)")),
            segment=ticket.get("segment", "enterprise"),
            arr_eur=int(ticket.get("arr_eur", 65000)),
            language=ticket.get("language", "fr"),
            text=combined or "Ticket Zendesk sans description détaillée.",
        )

    if source == "intercom":
        item = payload.get("item") if isinstance(payload.get("item"), dict) else payload
        body = str(item.get("body", item.get("text", ""))).strip()
        return FeedbackCreateRequest(
            channel="in_app",
            company=str(item.get("company", "Client Intercom")),
            author_role=str(item.get("user_role", "Utilisateur In-App (Intercom)")),
            segment=item.get("segment", "mid_market"),
            arr_eur=int(item.get("arr_eur", 24000)),
            language=item.get("language", "fr"),
            text=body or "Message Intercom sans texte.",
        )

    # Slack event adapter
    event = payload.get("event") if isinstance(payload.get("event"), dict) else payload
    text = str(event.get("text", payload.get("text", ""))).strip()
    channel_name = str(event.get("channel_name", "#product-feedback"))
    return FeedbackCreateRequest(
        channel="community",
        company=str(event.get("company", f"Slack {channel_name}")),
        author_role=str(event.get("user_role", f"CSM / Sales ({channel_name})")),
        segment=event.get("segment", "enterprise"),
        arr_eur=int(event.get("arr_eur", 45000)),
        language=event.get("language", "fr"),
        text=text or "Signal Slack sans texte.",
    )


def ingest_connector_webhook(
    svc: ServiceContainer,
    source: InboundConnector,
    payload: dict[str, Any],
) -> dict[str, Any]:
    req = normalize_inbound_webhook(source, payload)
    result = svc.ingestion.ingest_feedback(req)
    return {
        "source": source,
        "normalized_channel": req.channel,
        "quarantined": result.quarantined,
        "feedback": result.feedback.model_dump(),
        "invariant_report": result.invariant_report.model_dump(),
        "trace": result.trace.model_dump(),
    }


def export_to_po_tool(
    svc: ServiceContainer,
    target: OutboundConnector,
    feature_id: str | None = None,
    confirm_human: bool = False,
) -> dict[str, Any]:
    features = svc.repo.list_features()
    if not features:
        raise ValueError("Aucune feature disponible pour l'export.")

    if target == "slack_digest":
        valid_fbs = svc.repo.list_feedbacks(include_quarantined=False)
        all_fbs = svc.repo.list_feedbacks(include_quarantined=True)
        quarantined_n = len(all_fbs) - len(valid_fbs)
        at_risk_arr = compute_distinct_at_risk_arr(valid_fbs)
        top3 = features[:3]
        blocks = [
            {
                "type": "header",
                "text": {"type": "plain_text", "text": "PulsePO · Digest Arbitrage Kairo PM"},
            },
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": (
                        f"*{len(valid_fbs)} feedbacks vérifiés* · *{quarantined_n} injections bloquées (PO-I07)* · "
                        f"*ARR à risque : {at_risk_arr:,} €*".replace(",", " ")
                    ),
                },
            },
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": "*Top 3 priorités recommandées :*\n"
                    + "\n".join(
                        f"• *#{idx} [{f.moscow}] {f.title}* — Score `{f.composite_score:.1f}` ({f.story_points} pts)"
                        for idx, f in enumerate(top3, 1)
                    ),
                },
            },
        ]
        return {
            "target": "slack_digest",
            "mode": "dry_run_draft",
            "confirm_human_received": confirm_human,
            "guardrail_note": "PO-I09 : aucun envoi silencieux sans confirmation PO + SLACK_WEBHOOK_URL serveur.",
            "payload": {"channel": "#product-triage", "blocks": blocks},
        }

    chosen_id = feature_id or features[0].id
    feature = svc.repo.get_feature(chosen_id)
    if feature is None:
        raise KeyError(f"Feature introuvable : {chosen_id}")

    existing = [s for s in svc.repo.list_stories() if s.feature_id == feature.id]
    story = (
        existing[0]
        if existing
        else svc.story_generator.generate(StoryGenerateRequest(feature_id=feature.id, mode="offline")).story
    )

    if target == "jira":
        jira_issue = {
            "fields": {
                "project": {"key": "KAIRO"},
                "issuetype": {"name": "Story"},
                "summary": f"[{feature.id}] {story.title}",
                "priority": {
                    "name": "Highest" if feature.moscow == "Must" else ("High" if feature.moscow == "Should" else "Medium")
                },
                "labels": ["pulsepo-verified", feature.theme, f"moscow-{feature.moscow.lower()}"],
                "customfield_10016": story.story_points,
                "description": story.markdown_export,
            },
            "pulsepo_metadata": {
                "story_id": story.id,
                "source_feedback_ids": story.source_feedback_ids,
                "qa_test_case_count": len(story.test_cases),
                "requires_split": story.requires_split,
            },
        }
        return {
            "target": "jira",
            "endpoint": "POST /rest/api/3/issue",
            "mode": "dry_run_draft",
            "confirm_human_received": confirm_human,
            "guardrail_note": "PO-I09 : mode Draft-Only ; requiert confirmation PO explicite et JIRA_API_TOKEN serveur.",
            "payload": jira_issue,
        }

    # Linear GraphQL mutation
    priority_map = {"Must": 1, "Should": 2, "Could": 3, "Wont": 4}
    linear_graphql = {
        "operationName": "IssueCreate",
        "query": (
            "mutation IssueCreate($input: IssueCreateInput!) { "
            "issueCreate(input: $input) { success issue { id identifier url } } }"
        ),
        "variables": {
            "input": {
                "teamKey": "KAIRO",
                "title": f"[{feature.id}] {story.title}",
                "priority": priority_map.get(feature.moscow, 2),
                "estimate": story.story_points,
                "labelNames": ["pulsepo-verified", feature.theme],
                "description": story.markdown_export,
            }
        },
        "pulsepo_metadata": {
            "story_id": story.id,
            "source_feedback_ids": story.source_feedback_ids,
            "qa_test_case_count": len(story.test_cases),
        },
    }
    return {
        "target": "linear",
        "endpoint": "POST https://api.linear.app/graphql",
        "mode": "dry_run_draft",
        "confirm_human_received": confirm_human,
        "guardrail_note": "PO-I09 : mode Draft-Only ; requiert confirmation PO explicite et LINEAR_API_KEY serveur.",
        "payload": linear_graphql,
    }
