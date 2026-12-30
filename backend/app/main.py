"""FastAPI 应用工厂；健康检查与普通 GET 均无模型调用副作用。"""
from contextlib import asynccontextmanager
from datetime import datetime
from time import monotonic
from typing import Callable

from fastapi import FastAPI
from pydantic import ValidationError

from app.api.health import router
from app.api.business import router as business_router
from app.api.knowledge import router as knowledge_router
from app.api.runs import router as runs_router
from app.api.tts import router as tts_router
from app.core.cors import JSONCORSMiddleware
from app.core.errors import ErrorResponse, install_error_handlers
from app.core.settings import Settings
from app.db.database import Database
from app.services.runs import RunService, RunWorker, RunnerFactory, default_runner_factory


def create_app(
    settings: Settings | None = None,
    *,
    runner_factory: RunnerFactory | None = None,
    start_worker: bool = True,
    allow_paid: bool = False,
    clock: Callable[[], datetime] | None = None,
    timeout_seconds: float | None = None,
) -> FastAPI:
    resolved = settings or Settings()
    database = Database(resolved.database_path)
    service = RunService(
        database,
        resolved.vector_store_path,
        zone=resolved.learning_timezone,
        timeout_seconds=resolved.run_timeout_seconds if timeout_seconds is None else timeout_seconds,
        clock=clock,
    )
    factory = runner_factory or default_runner_factory(resolved, allow_paid=allow_paid)
    worker = RunWorker(service, factory)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # 仅在已有受管数据库时把遗留未完成 run 标为 interrupted，不在启动时自动建库或静默重跑。
        service.recover_interrupted()
        if start_worker:
            worker.start()
        try:
            yield
        finally:
            worker.stop()

    app = FastAPI(
        title='DeepTutor API', version='0.1.0',
        description='Step 4.4-04 持久生成队列、可信快照、讲义发布与全量 12 条原契约接口。',
        docs_url='/api/v1/docs', redoc_url=None, openapi_url='/api/v1/openapi.json',
        lifespan=lifespan,
    )
    app.state.settings = resolved
    app.state.started_at = monotonic()
    app.state.run_service = service
    app.state.run_worker = worker
    app.add_middleware(
        JSONCORSMiddleware, allow_origins=[app.state.settings.frontend_origin],
        allow_credentials=False, allow_methods=['GET', 'POST', 'PUT', 'OPTIONS'],
        allow_headers=['Content-Type', 'Idempotency-Key'],
    )
    install_error_handlers(app)
    app.include_router(router, prefix='/api/v1', responses={
        422: {'model': ErrorResponse}, 500: {'model': ErrorResponse},
    })
    app.include_router(business_router, prefix='/api/v1', responses={
        status: {'model': ErrorResponse} for status in (404, 409, 422, 503, 500)
    })
    app.include_router(knowledge_router, prefix='/api/v1', responses={
        status: {'model': ErrorResponse} for status in (404, 422, 503, 500)
    })
    app.include_router(runs_router, prefix='/api/v1', responses={
        status: {'model': ErrorResponse} for status in (404, 409, 422, 503, 500)
    })
    app.include_router(tts_router, prefix='/api/v1')
    return app


def configured_app() -> FastAPI:
    try:
        return create_app()
    except ValidationError:
        # 不输出可能带有密钥或本机路径的完整 settings ValidationError。
        raise SystemExit('配置无效，请检查项目根 .env 的字段类型、端口与本机 origin。') from None
