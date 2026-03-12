from datetime import datetime
from typing import Optional

from sqlalchemy import ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    institution_id: Mapped[int] = mapped_column(ForeignKey("institutions.id"))
    plaid_account_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    plaid_access_token: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(255))
    official_name: Mapped[Optional[str]] = mapped_column(String(255))
    type: Mapped[str] = mapped_column(String(50))  # checking, savings, investment, credit, loan
    subtype: Mapped[Optional[str]] = mapped_column(String(50))
    current_balance: Mapped[Optional[float]] = mapped_column(Numeric(12, 2))
    available_balance: Mapped[Optional[float]] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    last_synced: Mapped[Optional[datetime]] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)

    institution: Mapped["Institution"] = relationship(back_populates="accounts")  # noqa: F821
    transactions: Mapped[list["Transaction"]] = relationship(back_populates="account")  # noqa: F821
