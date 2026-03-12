from fastapi import APIRouter

from app.api.v1.plaid import router as plaid_router

router = APIRouter(prefix="/api/v1")
router.include_router(plaid_router)
