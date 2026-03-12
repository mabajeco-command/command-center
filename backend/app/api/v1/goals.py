from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.goal import Goal
from app.schemas.goal import GoalCreate, GoalOut, GoalUpdate

router = APIRouter(prefix="/goals", tags=["goals"])


def _goal_to_out(goal: Goal) -> GoalOut:
    target = float(goal.target_amount) if goal.target_amount else 0
    current = float(goal.current_amount) if goal.current_amount else 0
    progress = round(current / target * 100, 2) if target > 0 else 0.0

    data = GoalOut.model_validate(goal).model_dump()
    data["progress_pct"] = progress
    return GoalOut(**data)


@router.get("", response_model=list[GoalOut])
def list_goals(
    status: Optional[str] = Query(None, pattern="^(active|completed|paused)$"),
    goal_type: Optional[str] = Query(None, pattern="^(savings|debt_payoff|investment|emergency_fund)$"),
    db: Session = Depends(get_db),
):
    query = db.query(Goal)
    if status:
        query = query.filter(Goal.status == status)
    if goal_type:
        query = query.filter(Goal.goal_type == goal_type)

    goals = query.order_by(Goal.created_at.desc()).all()
    return [_goal_to_out(g) for g in goals]


@router.post("", response_model=GoalOut, status_code=201)
def create_goal(body: GoalCreate, db: Session = Depends(get_db)):
    goal = Goal(**body.model_dump())
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_to_out(goal)


@router.patch("/{goal_id}", response_model=GoalOut)
def update_goal(goal_id: int, body: GoalUpdate, db: Session = Depends(get_db)):
    goal = db.get(Goal, goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")

    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(goal, field, value)

    db.commit()
    db.refresh(goal)
    return _goal_to_out(goal)


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: int, db: Session = Depends(get_db)):
    goal = db.get(Goal, goal_id)
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")

    db.delete(goal)
    db.commit()
