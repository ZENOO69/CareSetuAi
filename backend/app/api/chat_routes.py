from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session
from app.core.rate_limit import limit_chat_requests
from app.core.security import verify_caretaker_token
from app.db.models import Household
from app.db.session import get_db
from app.schemas.care import SimpleChatRequest, SimpleChatResponse
from app.services import assistant_service
from app.services.auth import resolve_member_from_credentials

chat_router = APIRouter(prefix="/api", tags=["chat"])

@chat_router.get("/chat", include_in_schema=False)
def get_chat_info() -> dict[str, object]:
    return {
        "status": "online",
        "endpoint": "/api/chat",
        "method": "POST",
        "message": "Send a POST JSON payload with {\"message\": \"...\"} to chat with Elder Care AI, or use /docs.",
        "docs": "/docs",
    }

@chat_router.post(
    "/chat",
    response_model=SimpleChatResponse,
    operation_id="postSimpleChat",
    dependencies=[Depends(limit_chat_requests)],
)
def post_simple_chat(
    body: SimpleChatRequest,
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> SimpleChatResponse:
    target_household_id = (body.household_id or "").strip() or None
    actor = resolve_member_from_credentials(db, target_household_id, authorization, x_demo_actor)
    household = None
    if actor:
        locked = (x_consumer_mode or "").strip().lower() == "locked"
        if not locked or verify_caretaker_token(x_caretaker_token, actor.household_id):
            household = db.get(Household, actor.household_id)
        else:
            actor = None

    return assistant_service.answer_api_chat(
        db,
        message=body.message,
        language=body.language,
        history=body.history,
        household=household,
        actor=actor if household else None,
    )
