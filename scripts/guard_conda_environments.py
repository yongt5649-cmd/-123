"""记录既有 Conda 的包元数据指纹；不会安装或修改任何环境。"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/04_development/evidence/step4_1'

def snapshot(environments: list[str] | None = None) -> dict:
    if environments is None:
        result = subprocess.run([shutil.which('conda'), 'env', 'list', '--json'], capture_output=True, check=True)
        environments = json.loads(result.stdout)['envs']
    records = {}
    for name in environments:
        path = Path(name)
        if path.is_relative_to(ROOT / '.conda'):
            continue
        files = list((path / 'conda-meta').glob('*'))
        files += list((path / 'Lib/site-packages').glob('*.dist-info/RECORD'))
        records[name] = {p.relative_to(path).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                         for p in sorted(files) if p.is_file()}
    return records

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('label', choices=['before', 'after'])
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    # 完成后直接按原始清单读取，避免 Conda 注册表/插件的权限差异影响对比。
    original_paths = list(json.loads((OUT / 'conda_before.json').read_text(encoding='utf-8'))) if args.label == 'after' else None
    records = snapshot(original_paths)
    if args.label == 'before' and (OUT / 'conda_before.json').exists():
        raise FileExistsError('已有基线，不覆盖')
    (OUT / f'conda_{args.label}.json').write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Existing environments recorded:', len(records))
    if args.label == 'after':
        before = json.loads((OUT / 'conda_before.json').read_text(encoding='utf-8'))
        unchanged = records == before
        (OUT / 'conda_guard_result.json').write_text(json.dumps({'metadata_unchanged': unchanged, 'environment_count': len(before)}, indent=2), encoding='utf-8')
        print('Existing package metadata unchanged:', unchanged)
        if not unchanged:
            raise SystemExit(1)
