import datetime as _dt
from typing import ClassVar, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.life import LifeArea, LifeDate, LifeEvent, LifeGoal, LifeGoalStep

router = APIRouter(prefix="/life", tags=["life"])

GoalStatus = Literal["active", "paused", "completed"]
DateKind = Literal["birthday", "anniversary", "trip", "deadline", "other"]


# ── Schemas ─────────────────────────────────────────────────────────


class _Body(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class _Patch(_Body):
    """Partial update: only fields in `nullable` may be cleared with null."""

    nullable: ClassVar[tuple[str, ...]] = ()

    @model_validator(mode="after")
    def _no_null_required(self):
        for f in self.model_fields_set:
            if getattr(self, f) is None and f not in self.nullable:
                raise ValueError(f"{f} cannot be empty")
        return self


class AreaIn(_Body):
    name: str = Field(min_length=1, max_length=80)


class GoalIn(_Body):
    title: str = Field(min_length=1, max_length=255)
    area_id: Optional[int] = None
    notes: Optional[str] = None
    target_date: Optional[_dt.date] = None
    steps: list[str] = []


class GoalPatch(_Patch):
    nullable = ("area_id", "notes", "target_date")

    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    area_id: Optional[int] = None
    notes: Optional[str] = None
    target_date: Optional[_dt.date] = None
    status: Optional[GoalStatus] = None


class StepIn(_Body):
    title: str = Field(min_length=1, max_length=255)


class StepPatch(_Patch):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    done: Optional[bool] = None


class DateIn(_Body):
    title: str = Field(min_length=1, max_length=255)
    date: _dt.date
    kind: DateKind = "other"
    repeats_yearly: bool = False
    notes: Optional[str] = None


class DatePatch(_Patch):
    nullable = ("notes",)

    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    date: Optional[_dt.date] = None
    kind: Optional[DateKind] = None
    repeats_yearly: Optional[bool] = None
    notes: Optional[str] = None


class EventIn(_Body):
    title: str = Field(min_length=1, max_length=255)
    start_date: _dt.date
    end_date: Optional[_dt.date] = None  # defaults to start_date
    location: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None
    going: bool = False


class EventPatch(_Patch):
    nullable = ("location", "notes")

    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    start_date: Optional[_dt.date] = None
    end_date: Optional[_dt.date] = None
    location: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = None
    going: Optional[bool] = None


# ── Helpers ─────────────────────────────────────────────────────────


def _get(db: Session, model, row_id: int, label: str):
    row = db.get(model, row_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"{label} not found")
    return row


def _check_area(db: Session, area_id: Optional[int]) -> None:
    if area_id is not None and db.get(LifeArea, area_id) is None:
        raise HTTPException(status_code=422, detail="Life area not found")


def _goal_out(g: LifeGoal) -> dict:
    done = sum(1 for s in g.steps if s.done)
    return {
        "id": g.id,
        "title": g.title,
        "area_id": g.area_id,
        "notes": g.notes,
        "target_date": g.target_date,
        "status": g.status,
        "completed_on": g.completed_on,
        "steps": [{"id": s.id, "title": s.title, "done": s.done} for s in g.steps],
        "steps_done": done,
    }


def _on_year(d: _dt.date, year: int) -> _dt.date:
    try:
        return d.replace(year=year)
    except ValueError:  # Feb 29 in a non-leap year
        return _dt.date(year, 2, 28)


def next_occurrence(d: _dt.date, repeats_yearly: bool, today: _dt.date) -> _dt.date:
    """The date to count down to. One-off dates are returned as they are, even if past."""
    if not repeats_yearly or d >= today:
        return d
    this_year = _on_year(d, today.year)
    return this_year if this_year >= today else _on_year(d, today.year + 1)


def _date_out(d: LifeDate) -> dict:
    today = _dt.date.today()
    nxt = next_occurrence(d.date, d.repeats_yearly, today)
    return {
        "id": d.id,
        "title": d.title,
        "date": d.date,
        "kind": d.kind,
        "repeats_yearly": d.repeats_yearly,
        "notes": d.notes,
        "next_date": nxt,
        "days_until": (nxt - today).days,
    }


def _saved_goal(db: Session, goal: LifeGoal) -> dict:
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


# ── Areas ───────────────────────────────────────────────────────────


@router.get("/areas")
def list_areas(db: Session = Depends(get_db)):
    return [{"id": a.id, "name": a.name} for a in db.query(LifeArea).order_by(LifeArea.id)]


@router.post("/areas")
def create_area(body: AreaIn, db: Session = Depends(get_db)):
    area = LifeArea(name=body.name)
    db.add(area)
    db.commit()
    return {"id": area.id, "name": area.name}


@router.patch("/areas/{area_id}")
def rename_area(area_id: int, body: AreaIn, db: Session = Depends(get_db)):
    area = _get(db, LifeArea, area_id, "Life area")
    area.name = body.name
    db.commit()
    return {"id": area.id, "name": area.name}


@router.delete("/areas/{area_id}")
def delete_area(area_id: int, db: Session = Depends(get_db)):
    """Goals in the area are kept, without an area."""
    area = _get(db, LifeArea, area_id, "Life area")
    db.query(LifeGoal).filter(LifeGoal.area_id == area_id).update({"area_id": None})
    db.delete(area)
    db.commit()
    return {"ok": True}


# ── Goals and steps ─────────────────────────────────────────────────


@router.get("/goals")
def list_goals(db: Session = Depends(get_db)):
    return [_goal_out(g) for g in db.query(LifeGoal).order_by(LifeGoal.id)]


@router.post("/goals")
def create_goal(body: GoalIn, db: Session = Depends(get_db)):
    _check_area(db, body.area_id)
    goal = LifeGoal(**body.model_dump(exclude={"steps"}))
    goal.steps = [LifeGoalStep(title=t[:255]) for t in body.steps if t]
    db.add(goal)
    return _saved_goal(db, goal)


@router.patch("/goals/{goal_id}")
def update_goal(goal_id: int, body: GoalPatch, db: Session = Depends(get_db)):
    goal = _get(db, LifeGoal, goal_id, "Goal")
    changes = body.model_dump(exclude_unset=True)
    _check_area(db, changes.get("area_id"))
    if "status" in changes and changes["status"] != goal.status:
        goal.completed_on = _dt.date.today() if changes["status"] == "completed" else None
    for k, v in changes.items():
        setattr(goal, k, v)
    return _saved_goal(db, goal)


@router.delete("/goals/{goal_id}")
def delete_goal(goal_id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, LifeGoal, goal_id, "Goal"))
    db.commit()
    return {"ok": True}


@router.post("/goals/{goal_id}/steps")
def add_step(goal_id: int, body: StepIn, db: Session = Depends(get_db)):
    goal = _get(db, LifeGoal, goal_id, "Goal")
    goal.steps.append(LifeGoalStep(title=body.title))
    return _saved_goal(db, goal)


@router.patch("/steps/{step_id}")
def update_step(step_id: int, body: StepPatch, db: Session = Depends(get_db)):
    step = _get(db, LifeGoalStep, step_id, "Step")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(step, k, v)
    return _saved_goal(db, step.goal)


@router.delete("/steps/{step_id}")
def delete_step(step_id: int, db: Session = Depends(get_db)):
    step = _get(db, LifeGoalStep, step_id, "Step")
    goal = step.goal
    goal.steps.remove(step)
    return _saved_goal(db, goal)


# ── Important dates ─────────────────────────────────────────────────


@router.get("/dates")
def list_dates(db: Session = Depends(get_db)):
    return sorted((_date_out(d) for d in db.query(LifeDate)), key=lambda d: (d["next_date"], d["id"]))


@router.post("/dates")
def create_date(body: DateIn, db: Session = Depends(get_db)):
    row = LifeDate(**body.model_dump())
    db.add(row)
    db.commit()
    return _date_out(row)


@router.patch("/dates/{date_id}")
def update_date(date_id: int, body: DatePatch, db: Session = Depends(get_db)):
    row = _get(db, LifeDate, date_id, "Date")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(row, k, v)
    db.commit()
    return _date_out(row)


@router.delete("/dates/{date_id}")
def delete_date(date_id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, LifeDate, date_id, "Date"))
    db.commit()
    return {"ok": True}


# ── Events ──────────────────────────────────────────────────────────


def _event_out(e: LifeEvent) -> dict:
    return {
        "id": e.id,
        "title": e.title,
        "start_date": e.start_date,
        "end_date": e.end_date,
        "location": e.location,
        "notes": e.notes,
        "going": e.going,
    }


def _save_event(db: Session, event: LifeEvent) -> dict:
    if event.end_date < event.start_date:
        db.rollback()
        raise HTTPException(status_code=422, detail="The end date is before the start date")
    db.add(event)
    db.commit()
    return _event_out(event)


@router.get("/events")
def list_events(db: Session = Depends(get_db)):
    return [_event_out(e) for e in db.query(LifeEvent).order_by(LifeEvent.start_date, LifeEvent.id)]


@router.post("/events")
def create_event(body: EventIn, db: Session = Depends(get_db)):
    data = body.model_dump()
    data["end_date"] = data["end_date"] or data["start_date"]
    return _save_event(db, LifeEvent(**data))


@router.patch("/events/{event_id}")
def update_event(event_id: int, body: EventPatch, db: Session = Depends(get_db)):
    event = _get(db, LifeEvent, event_id, "Event")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(event, k, v)
    return _save_event(db, event)


@router.delete("/events/{event_id}")
def delete_event(event_id: int, db: Session = Depends(get_db)):
    db.delete(_get(db, LifeEvent, event_id, "Event"))
    db.commit()
    return {"ok": True}
