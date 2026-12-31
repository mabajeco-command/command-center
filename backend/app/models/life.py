import datetime as _dt
from datetime import datetime
from typing import Optional

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class LifeArea(Base):
    """A part of life that goals are grouped under, e.g. "Career & business"."""

    __tablename__ = "life_areas"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)


class LifeGoal(Base):
    """A non-money goal. Progress is the share of its steps that are done.
    Money goals stay in the goals table."""

    __tablename__ = "life_goals"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    area_id: Mapped[Optional[int]] = mapped_column(ForeignKey("life_areas.id", ondelete="SET NULL"), index=True)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    target_date: Mapped[Optional[_dt.date]] = mapped_column()
    status: Mapped[str] = mapped_column(String(20), default="active")  # active, paused, completed
    completed_on: Mapped[Optional[_dt.date]] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=datetime.utcnow, onupdate=datetime.utcnow)

    steps: Mapped[list["LifeGoalStep"]] = relationship(
        back_populates="goal", cascade="all, delete-orphan", order_by="LifeGoalStep.id"
    )


class LifeGoalStep(Base):
    __tablename__ = "life_goal_steps"

    id: Mapped[int] = mapped_column(primary_key=True)
    goal_id: Mapped[int] = mapped_column(ForeignKey("life_goals.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    done: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)

    goal: Mapped[LifeGoal] = relationship(back_populates="steps")


class LifeDate(Base):
    """A birthday, trip, deadline or other date worth a countdown."""

    __tablename__ = "life_dates"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    date: Mapped[_dt.date] = mapped_column()
    kind: Mapped[str] = mapped_column(String(20), default="other")  # birthday, anniversary, trip, deadline, other
    repeats_yearly: Mapped[bool] = mapped_column(default=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)


class LifeEvent(Base):
    """A conference, festival, meetup or other event, one day or several."""

    __tablename__ = "life_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    start_date: Mapped[_dt.date] = mapped_column(index=True)
    end_date: Mapped[_dt.date] = mapped_column()  # same as start_date for one-day events
    location: Mapped[Optional[str]] = mapped_column(String(255))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    going: Mapped[bool] = mapped_column(default=False)  # False = just an option
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
