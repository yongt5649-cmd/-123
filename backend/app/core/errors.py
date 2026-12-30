"""保持与设计附件一致的三字段错误响应，不回显请求值或密钥。"""
import logging
import sqlite3

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

logger = logging.getLogger('deeptutor')


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, retryable: bool = False):
        super().__init__(code)
        self.status, self.code, self.message, self.retryable = status, code, message, retryable


class ErrorResponse(BaseModel):
    code: str
    message: str
    retryable: bool


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def business_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content={
            'code': exc.code, 'message': exc.message, 'retryable': exc.retryable,
        })

    @app.exception_handler(sqlite3.OperationalError)
    async def database_error(_request: Request, exc: sqlite3.OperationalError) -> JSONResponse:
        busy = getattr(exc, 'sqlite_errorcode', 0) in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED)
        return JSONResponse(status_code=503, content={
            'code': 'DATABASE_BUSY' if busy else 'DATABASE_UNAVAILABLE',
            'message': '数据库忙，请稍后重试。' if busy else '数据库暂时不可用，请检查初始化与版本。',
            'retryable': busy,
        })

    @app.exception_handler(sqlite3.IntegrityError)
    async def constraint_error(_request: Request, _exc: sqlite3.IntegrityError) -> JSONResponse:
        return JSONResponse(status_code=409, content={
            'code': 'STATE_CONFLICT', 'message': '数据约束冲突，操作未生效。', 'retryable': False,
        })

    @app.exception_handler(sqlite3.DatabaseError)
    async def invalid_database(_request: Request, _exc: sqlite3.DatabaseError) -> JSONResponse:
        return JSONResponse(status_code=503, content={
            'code': 'DATABASE_UNAVAILABLE', 'message': '数据库文件或结构无效，请检查初始化与备份。', 'retryable': False,
        })

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, _exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={
            'code': 'VALIDATION_ERROR', 'message': '请求参数不符合接口要求。', 'retryable': False,
        })

    @app.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException) -> JSONResponse:
        messages = {404: ('NOT_FOUND', '请求的资源不存在。'),
                    405: ('METHOD_NOT_ALLOWED', '该接口不支持此请求方法。')}
        code, message = messages.get(exc.status_code, ('HTTP_ERROR', '请求未能完成。'))
        return JSONResponse(status_code=exc.status_code, headers=exc.headers, content={
            'code': code, 'message': message, 'retryable': exc.status_code >= 500,
        })

    @app.exception_handler(Exception)
    async def unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        # 不记录异常内容、请求正文或完整配置，避免后续凭据泄漏。
        logger.error('Unhandled exception type: %s', type(exc).__name__)
        return JSONResponse(status_code=500, content={
            'code': 'INTERNAL_ERROR', 'message': '服务暂时无法处理请求，请稍后重试。', 'retryable': True,
        })
