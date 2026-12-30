"""进程存活检查，不初始化数据库、不访问模型或网络。"""
from datetime import datetime, timezone
from time import monotonic
from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

router = APIRouter()


class HealthChecks(BaseModel):
    api: Literal['available']
    database: Literal['not_initialized', 'not_checked']
    model: Literal['not_enabled']


class HealthResponse(BaseModel):
    status: Literal['ok']
    service: Literal['DeepTutor API']
    version: str
    checked_at: datetime
    uptime_seconds: float
    checks: HealthChecks


@router.get('/health', response_model=HealthResponse, tags=['health'])
def health(request: Request, response: Response) -> HealthResponse:
    """HTTP 200 仅表示 API 可响应，不代表数据库/RAG/模型已就绪。"""
    response.headers['Cache-Control'] = 'no-store'
    settings = request.app.state.settings
    return HealthResponse(
        status='ok', service='DeepTutor API', version=request.app.version,
        checked_at=datetime.now(timezone.utc),
        uptime_seconds=round(monotonic() - request.app.state.started_at, 3),
        checks=HealthChecks(api='available',
                            database='not_checked' if settings.database_path.exists() else 'not_initialized',
                            model='not_enabled'),
    )
