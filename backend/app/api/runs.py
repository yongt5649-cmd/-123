"""生成任务入队、只读状态轮询与讲义查询接口（原契约 3 条路径）。"""
from typing import Annotated

from fastapi import APIRouter, Header, Request, status

from app.schemas.business import LessonResponse, RunCreated, RunInput, RunStatusResponse
from app.services.runs import LessonService, RunService

router = APIRouter()
RequestKey = Annotated[str, Header(alias='Idempotency-Key', min_length=1, max_length=128, pattern=r'^[\x21-\x7e]+$')]


def run_service(request: Request) -> RunService:
    return request.app.state.run_service


@router.post('/runs', response_model=RunCreated, status_code=status.HTTP_202_ACCEPTED, tags=['runs'])
def create_run(value: RunInput, request: Request, key: RequestKey):
    result = run_service(request).enqueue(value, key)
    # 事务已提交后再唤醒后台 worker，确保其立即可见 queued 记录。
    worker = getattr(request.app.state, 'run_worker', None)
    if worker is not None:
        worker.notify()
    return result


@router.get('/runs/{id}', response_model=RunStatusResponse, tags=['runs'])
def get_run(id: str, request: Request):
    return run_service(request).get(id)


@router.get('/lessons/{id}', response_model=LessonResponse, tags=['lessons'])
def get_lesson(id: str, request: Request):
    return LessonService(run_service(request).database).get(id)
