"""保留 Starlette CORS 校验，将预检拒绝也转换为统一错误协议。"""
from starlette.datastructures import Headers
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse, Response


class JSONCORSMiddleware(CORSMiddleware):
    def preflight_response(self, request_headers: Headers) -> Response:
        response = super().preflight_response(request_headers)
        if response.status_code != 400:
            return response
        headers = {key: value for key, value in response.headers.items()
                   if key.lower() not in ('content-length', 'content-type')}
        return JSONResponse(status_code=400, headers=headers, content={
            'code': 'CORS_NOT_ALLOWED', 'message': '请求的来源、方法或请求头未获允许。', 'retryable': False,
        })
