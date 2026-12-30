"""真实单次付费连通测试；只有明确授权后才运行--allow-paid。"""
import argparse
from dataclasses import asdict
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.agents.deepseek import DeepSeekClient, GenerationError
from app.core.settings import Settings
from app.schemas.business import StrictModel


class SmokeOutput(StrictModel):
    ok: bool


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--allow-paid', action='store_true', help='仅在用户明确授权单次费用后使用')
    args = parser.parse_args()
    if not args.allow_paid:
        raise SystemExit('未执行网络调用。请先获单次费用授权并本地设置Key/模型，再传--allow-paid。')
    try:
        result = DeepSeekClient(Settings()).generate('返回json对象，例如{"ok":true}。',
            '连通检查，请返回ok为true的json对象。', SmokeOutput, allow_paid=True, max_tokens=64, timeout_seconds=30)
        report = {'live': True, 'model': result.model, 'data': result.data.model_dump(),
                  'usage': asdict(result.usage), 'elapsed_ms': result.elapsed_ms}
    except GenerationError as error:
        report = {'live': True, 'success': False, 'code': error.code,
                  'usage': asdict(error.usage) if error.usage else None}
    folder = ROOT / 'docs/04_development/evidence/step4_4_01'
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'live_smoke.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))
    if report.get('success') is False:
        raise SystemExit(1)
