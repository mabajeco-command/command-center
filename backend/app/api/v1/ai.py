import datetime as _dt
import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.services.ai_service import generate_insights, chat

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


# ── Schemas ──────────────────────────────────────────────────────────

class InsightItem(BaseModel):
    tag: str
    priority: str
    title: str
    subtitle: str


class InsightsResponse(BaseModel):
    insights: list[InsightItem]
    generated_at: str


class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []


class ChatResponse(BaseModel):
    response: str
    tokens_used: int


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
