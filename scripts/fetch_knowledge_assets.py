"""按已保存的固定URL和哈希复现单节原文/模型；不抓取整站、不覆盖已有文件。"""
import argparse
import json
from pathlib import Path
import sys
from urllib.parse import urlsplit
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.rag.files import digest


def download(url: str, target: Path, expected_hash: str, expected_size: int | None = None):
    if (not target.resolve().is_relative_to(ROOT) or urlsplit(url).scheme != 'https'
            or urlsplit(url).hostname not in ('raw.githubusercontent.com', 'huggingface.co')):
        raise ValueError('只接受清单中的HTTPS官方资源和项目内目标路径')
    if target.exists():
        if digest(target.read_bytes()) != expected_hash:
            raise FileExistsError('已有文件哈希不一致，不自动覆盖，请先检查备份。')
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    temp = target.with_suffix(target.suffix + '.download')
    try:
        # 仅当前请求直连，不修改系统代理或关闭TLS验证。
        with build_opener(ProxyHandler({})).open(url, timeout=60) as response, temp.open('xb') as stream:
            received = 0
            while data := response.read(1024 * 1024):
                received += len(data)
                if received > (expected_size if expected_size is not None else 10_000_000):
                    raise ValueError('文件超过已声明下载范围')
                stream.write(data)
        raw = temp.read_bytes()
        if digest(raw) != expected_hash or expected_size is not None and len(raw) != expected_size:
            raise ValueError('下载哈希或字节数不一致')
        temp.replace(target)
    finally:
        temp.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='模型约96.4MB，来源/许可约21KB；只下载指定文件。')
    parser.add_argument('--sources', type=Path)
    parser.add_argument('--model', action='store_true')
    args = parser.parse_args()
    if not args.sources and not args.model:
        parser.error('请显式指定--sources清单或--model')
    if args.sources:
        sources = json.loads(args.sources.read_text(encoding='utf-8'))
        for source in sources:
            download(source['url'], ROOT / source['local_path'], source['sha256'])
            download(source['license_url'], ROOT / source['license_path'], source['license_sha256'])
        print('来源/许可文件哈希复核通过；未修改人工审核状态。')
    if args.model:
        manifest = json.loads((ROOT / 'docs/04_development/evidence/step4_3/model_manifest.json').read_text(encoding='utf-8'))
        folder = ROOT / 'models/bge-small-zh-v1.5' / manifest['revision']
        if sum(f['bytes'] for f in manifest['files']) > 100_000_000:
            raise ValueError('模型文件超出声明范围')
        for item in manifest['files']:
            download(f"https://huggingface.co/BAAI/bge-small-zh-v1.5/resolve/{manifest['revision']}/{item['name']}",
                     folder / item['name'], item['sha256'], item['bytes'])
        target = folder / 'model_manifest.json'
        data = json.dumps(manifest, ensure_ascii=False, indent=2).encode('utf-8')
        if target.exists() and json.loads(target.read_text(encoding='utf-8')) != manifest:
            raise FileExistsError('已有模型清单不一致，不覆盖。')
        if not target.exists():
            target.write_bytes(data)
        print('固定revision模型文件哈希复核通过；无远程代码执行、无模型API调用。')
