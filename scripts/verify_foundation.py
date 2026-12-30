"""真实 HTTP 验证：后端、Vite 代理、文档与前端资源；不冒充浏览器测试。"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.api.health import HealthResponse
from app.core.settings import Settings


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--expect-backend-down', action='store_true')
    parser.add_argument('--output-dir', type=Path, default=Path('docs/04_development/evidence/step4_1'))
    args = parser.parse_args()
    settings = Settings()
    frontend = settings.frontend_origin
    backend = f'http://{settings.app_host}:{settings.app_port}'
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def get(url: str, headers: dict | None = None) -> tuple[int, dict, bytes]:
        request = urllib.request.Request(url, headers=headers or {})
        try:
            response = opener.open(request, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            return response.status, dict(response.headers), response.read()

    status, _, html = get(frontend)
    assert status == 200 and 'DeepTutor' in html.decode('utf-8')
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'frontend_http': status,
              'browser_automation': 'unavailable_host_and_native_pipe'}
    if args.expect_backend_down:
        proxy_status, _, _ = get(frontend + '/api/v1/health')
        assert proxy_status in (500, 502, 503), proxy_status
        report.update({'mode': 'backend_down', 'proxy_status': proxy_status})
    else:
        direct_status, direct_headers, direct_body = get(backend + '/api/v1/health')
        proxy_status, proxy_headers, proxy_body = get(frontend + '/api/v1/health')
        assert direct_status == proxy_status == 200
        direct = HealthResponse.model_validate_json(direct_body)
        proxied = HealthResponse.model_validate_json(proxy_body)
        assert direct.service == proxied.service and direct.checks == proxied.checks
        assert any(k.lower() == 'cache-control' and v == 'no-store' for k, v in proxy_headers.items())
        error_status, _, error_body = get(backend + '/api/v1/missing')
        assert error_status == 404 and set(json.loads(error_body)) == {'code', 'message', 'retryable'}
        schema_status, _, schema_body = get(backend + '/api/v1/openapi.json')
        assert schema_status == 200 and '/api/v1/health' in json.loads(schema_body)['paths']
        assert get(backend + '/api/v1/docs')[0] == 200
        # Vite 开发模块或生产预览入口都应真实存在，而不仅仅是 index.html 200。
        scripts = re.findall(r'<script[^>]+src="([^"]+)"', html.decode('utf-8'))
        assert scripts
        assets = {script: get(frontend + script)[0] for script in scripts if script.startswith('/')}
        assert assets and all(code == 200 for code in assets.values())
        report.update({'mode': 'healthy', 'backend_http': direct_status, 'proxy_http': proxy_status,
                       'health': json.loads(proxy_body), 'frontend_assets': assets, 'openapi_http': schema_status,
                       'docs_http': 200, 'error_protocol_http': error_status})
    out = (ROOT / args.output_dir).resolve()
    if not out.is_relative_to(ROOT):
        raise SystemExit('证据仅写当前项目目录。')
    out.mkdir(parents=True, exist_ok=True)
    (out / ('http_backend_down.json' if args.expect_backend_down else 'http_healthy.json')).write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
