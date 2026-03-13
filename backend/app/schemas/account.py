from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class AccountOut(BaseModel):
    id: int
    name: str
    official_name: Optional[str] = None
    type: str
    subtype: Optional[str] = None
    current_balance: Optional[float] = None
    available_balance: Optional[float] = None
    currency: str
    institution_name: Optional[str] = None
    last_synced: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AccountSummary(BaseModel):
    total_assets: float
    total_liabilities: float
    net_worth: float
    account_count: int
