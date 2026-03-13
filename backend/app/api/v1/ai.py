import datetime as _dt
import json
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.digest import Digest
from app.services.ai_service import generate_insights, chat, insight_chat, scenario_analysis, tax_insights, generate_weekly_digest

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


# ── Schemas ──────────────────────────────────────────────────────────

class KeyNumber(BaseModel):
    label: str
    value: str
    type: str  # positive | negative | neutral


class InsightItem(BaseModel):
    id: str
    tag: str
    priority: str
    title: str
    subtitle: str
    detail: str
    key_numbers: list[KeyNumber]
    opening_message: str


class InsightsResponse(BaseModel):
    insights: list[InsightItem]
    generated_at: str


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []


class InsightChatRequest(BaseModel):
    insight_id: str
    insight_title: str
    insight_detail: str
    message: str
    history: list[dict] = []


class ChatResponse(BaseModel):
    response: str
    tokens_used: int


class ScenarioRequest(BaseModel):
    scenario: str
    time_horizons: list[int] = [1, 5, 10]


# ── Endpoints ────────────────────────────────────────────────────────

@router.post("/insights", response_model=InsightsResponse)
def get_insights(db: Session = Depends(get_db)):
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    try:
        insights = generate_insights(db)
    except Exception as e:
        logger.exception("Failed to generate insights")
        raise HTTPException(status_code=500, detail="Failed to generate insights.")

    return InsightsResponse(
        insights=[InsightItem(**i) for i in insights],
        generated_at=_dt.datetime.now(_dt.timezone.utc).isoformat(),
    )


@router.post("/chat", response_model=ChatResponse)
def chat_endpoint(body: ChatRequest, db: Session = Depends(get_db)):
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    if not body.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    try:
        response_text, tokens = chat(body.message, body.history, db)
    except Exception as e:
        logger.exception("Failed to get chat response")
        raise HTTPException(status_code=500, detail="Failed to get AI response.")

    return ChatResponse(response=response_text, tokens_used=tokens)


@router.post("/scenario")
def scenario_endpoint(body: ScenarioRequest, db: Session = Depends(get_db)):
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    if not body.scenario.strip():
        raise HTTPException(status_code=400, detail="Scenario cannot be empty.")

    try:
        result = scenario_analysis(body.scenario, body.time_horizons, db)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception:
        logger.exception("Failed to analyze scenario")
        raise HTTPException(status_code=500, detail="Failed to analyze scenario.")

    return result


@router.get("/tax-insights")
def tax_insights_endpoint(db: Session = Depends(get_db)):
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    try:
        result = tax_insights(db)
    except Exception:
        logger.exception("Failed to generate tax insights")
        raise HTTPException(status_code=500, detail="Failed to generate tax insights.")

    return result


@router.post("/insight-chat", response_model=ChatResponse)
def insight_chat_endpoint(body: InsightChatRequest, db: Session = Depends(get_db)):
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    if not body.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    try:
        response_text, tokens = insight_chat(
            insight_title=body.insight_title,
            insight_detail=body.insight_detail,
            message=body.message,
            history=body.history,
            db=db,
        )
    except Exception as e:
        logger.exception("Failed to get insight chat response")
        raise HTTPException(status_code=500, detail="Failed to get AI response.")

    return ChatResponse(response=response_text, tokens_used=tokens)


# ── Weekly Digest ───────────────────────────────────────────────────

@router.get("/weekly-digest")
def weekly_digest_endpoint(force: bool = Query(False), db: Session = Depends(get_db)):
    """Get the latest weekly digest, generating a new one if needed."""
    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI features unavailable — ANTHROPIC_API_KEY not configured.",
        )

    today = _dt.date.today()
    monday = today - _dt.timedelta(days=today.weekday())
    sunday = monday + _dt.timedelta(days=6)
    week_label = f"Week of {monday.strftime('%b %d')} - {sunday.strftime('%b %d, %Y')}"

    existing = (
        db.query(Digest)
        .filter(Digest.week_label == week_label)
        .first()
    )

    if existing and not force:
        return {
            "id": existing.id,
            "week_label": existing.week_label,
            "generated_at": existing.generated_at.isoformat() if existing.generated_at else None,
            "is_read": existing.is_read,
            "dismissed_at": existing.dismissed_at.isoformat() if existing.dismissed_at else None,
            "sections": json.loads(existing.content_json),
        }

    try:
        sections = generate_weekly_digest(db)
    except Exception:
        logger.exception("Failed to generate weekly digest")
        raise HTTPException(status_code=500, detail="Failed to generate weekly digest.")

    now = _dt.datetime.now(_dt.timezone.utc)

    if existing:
        existing.content_json = json.dumps(sections)
        existing.generated_at = now
        existing.is_read = False
        existing.dismissed_at = None
        db.commit()
        db.refresh(existing)
        digest = existing
    else:
        digest = Digest(
            week_label=week_label,
            content_json=json.dumps(sections),
            generated_at=now,
        )
        db.add(digest)
        db.commit()
        db.refresh(digest)

    # Prune old digests — keep last 12 weeks
    all_digests = db.query(Digest).order_by(Digest.generated_at.desc()).all()
    if len(all_digests) > 12:
        for old in all_digests[12:]:
            db.delete(old)
        db.commit()

    return {
        "id": digest.id,
        "week_label": digest.week_label,
        "generated_at": digest.generated_at.isoformat() if digest.generated_at else None,
        "is_read": digest.is_read,
        "dismissed_at": digest.dismissed_at.isoformat() if digest.dismissed_at else None,
        "sections": sections,
    }


@router.get("/digests")
def digests_history(limit: int = Query(12, le=52), db: Session = Depends(get_db)):
    """Return the last N weekly digests."""
    digests = (
        db.query(Digest)
        .order_by(Digest.generated_at.desc())
        .limit(limit)
        .all()
    )

    return [
        {
            "id": d.id,
            "week_label": d.week_label,
            "generated_at": d.generated_at.isoformat() if d.generated_at else None,
            "is_read": d.is_read,
            "headline": json.loads(d.content_json).get("headline", "") if d.content_json else "",
        }
        for d in digests
    ]


@router.post("/digests/{digest_id}/read")
def mark_digest_read(digest_id: int, db: Session = Depends(get_db)):
    """Mark a digest as read."""
    digest = db.query(Digest).filter(Digest.id == digest_id).first()
    if not digest:
        raise HTTPException(status_code=404, detail="Digest not found.")
    digest.is_read = True
    db.commit()
    return {"status": "ok"}


@router.post("/digests/{digest_id}/dismiss")
def dismiss_digest(digest_id: int, db: Session = Depends(get_db)):
    """Dismiss a digest card from the dashboard."""
    digest = db.query(Digest).filter(Digest.id == digest_id).first()
    if not digest:
        raise HTTPException(status_code=404, detail="Digest not found.")
    digest.dismissed_at = _dt.datetime.now(_dt.timezone.utc)
    digest.is_read = True
    db.commit()
    return {"status": "ok"}


@router.get("/digests/{digest_id}")
def get_digest_detail(digest_id: int, db: Session = Depends(get_db)):
    """Get a single digest by ID with full content."""
    digest = db.query(Digest).filter(Digest.id == digest_id).first()
    if not digest:
        raise HTTPException(status_code=404, detail="Digest not found.")
    return {
        "id": digest.id,
        "week_label": digest.week_label,
        "generated_at": digest.generated_at.isoformat() if digest.generated_at else None,
        "is_read": digest.is_read,
        "dismissed_at": digest.dismissed_at.isoformat() if digest.dismissed_at else None,
        "sections": json.loads(digest.content_json) if digest.content_json else {},
    }
