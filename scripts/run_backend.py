"""使用当前解释器与根 .env 启动后端，不依赖 conda activate。"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))

if __name__ == '__main__':
    import uvicorn
    from pydantic import ValidationError
    from app.core.settings import Settings

    try:
        settings = Settings()
    except ValidationError:
        raise SystemExit('配置无效，请检查项目根 .env 的字段类型与本机地址。') from None
    print(f'Python: {sys.executable}', flush=True)
    uvicorn.run('app.main:configured_app', factory=True, host=settings.app_host,
                port=settings.app_port, log_level='info', access_log=False)
