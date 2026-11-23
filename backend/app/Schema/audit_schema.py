from datetime import datetime
from typing import Any

from app.Schema.common_schema import ORMModel
from app.Schema.user_schema import UserSummary


class AuditLogOut(ORMModel):
    id: int
    actor: UserSummary | None
    action: str
    entity: str | None
    entity_id: int | None
    ip: str | None
    details: dict[str, Any]
    created_at: datetime
