"""在目标环境中根据当前安装结果锁定实际依赖闭包，不联网。"""
from importlib import metadata
import argparse
import json
from pathlib import Path
import re

from packaging.requirements import Requirement

ROOT = Path(__file__).resolve().parents[1]


def closure(roots: list[str]) -> list[str]:
    found = {}
    pending = list(roots)
    while pending:
        name = re.sub(r'[-_.]+', '-', pending.pop()).lower()
        if name in found:
            continue
        distribution = metadata.distribution(name)
        found[name] = distribution.version
        for dependency in distribution.requires or []:
            requirement = Requirement(dependency)
            if requirement.marker is None or requirement.marker.evaluate({'extra': ''}):
                if metadata.version(requirement.name) not in requirement.specifier:
                    raise RuntimeError(f'依赖约束不满足: {requirement.name}')
                pending.append(requirement.name)
    return [f'{name}=={version}' for name, version in sorted(found.items())]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--rag', action='store_true', help='只导出独立RAG闭包，不覆盖4.1基础锁')
    args = parser.parse_args()
    runtime = ['fastapi', 'pydantic', 'pydantic-settings', 'uvicorn']
    if args.rag:
        runtime += ['networkx', 'chromadb', 'rank-bm25', 'transformers', 'torch']
    suffix = '-rag' if args.rag else ''
    for filename, roots in [(f'requirements{suffix}.lock.txt', runtime),
                            (f'requirements{suffix}-dev.lock.txt', runtime + ['pytest', 'httpx2'])]:
        lines = closure(roots)
        if args.rag:
            direct = json.loads(metadata.distribution('torch').read_text('direct_url.json'))
            sha = direct['archive_info']['hashes']['sha256']
            lines = [f"torch @ {direct['url'].split('#')[0]}#sha256={sha}" if line.startswith('torch==') else line for line in lines]
        (ROOT / 'backend' / filename).write_text(
            '# Generated on Windows / Python 3.11; exact installed dependency closure.\n'
            + '\n'.join(lines) + '\n', encoding='utf-8')
        print(filename, len(lines), 'pinned packages')
