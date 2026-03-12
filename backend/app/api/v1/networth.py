import datetime as _dt
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.networth_service import (
    calculate_current_networth,
    get_history,
    take_snapshot,
)

router = APIRouter(prefix="/networth", tags=["net worth"])


class NetWorthCurrent(BaseModel):
    total_assets: float
    total_liabilities: float
    net_worth: float
    breakdown: dict


class NetWorthSnapshotOut(BaseModel):
    id: int
    date: _dt.date
    total_assets: float
    total_liabilities: float
    net_worth: float
    snapshot_data: Optional[dict] = None
    created_at: _dt.datetime

    model_config = {"from_attributes": True}


@router.get("/current", response_model=NetWorthCurrent)
def current_networth(db: Session = Depends(get_db)):
    return calculate_current_networth(db)


@router.get("/history", response_model=list[NetWorthSnapshotOut])
def networth_history(
    period: str = Query("30d", pattern="^(7d|30d|90d|1y|all)$"),
    db: Session = Depends(get_db),
):
    return get_history(db, period)


@router.post("/snapshot", response_model=NetWorthSnapshotOut)
def create_snapshot(db: Session = Depends(get_db)):
    return take_snapshot(db)
