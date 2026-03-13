import datetime as _dt
import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.services.ai_service import generate_insights, chat, insight_chat, scenario_analysis, tax_insights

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
