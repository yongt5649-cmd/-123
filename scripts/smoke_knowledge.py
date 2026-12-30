"""真实BGE/Chroma和HTTP，全部写唯一隔离库；不代表人工教学审核。"""
import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.error import URLError
from urllib.request import urlopen
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.core.settings import Settings
from app.db.database import Database
from app.rag.embedding import LocalBGE
from app.rag.files import atomic_json
from app.rag.index import IndexBuilder
from app.rag.retrieval import Retriever, validate_citations
from app.schemas.knowledge import HumanReview, SourceManifest

QUERIES = ['链式法则在反向传播中如何计算梯度？', '前向传播为什么需要存储中间变量？', '权重衰减的正则化项如何参与梯度？']


def worker(folder: Path, mode: str):
    settings = Settings(_env_file=None)
    database = Database(folder / 'smoke.sqlite3')
    embedder = LocalBGE(settings.embedding_model_path)
    if mode == 'build':
        database.initialize()
        sources = [SourceManifest.model_validate(s) for s in json.loads((ROOT / 'data/manifests/sources.pending.json').read_text(encoding='utf-8'))]
        # 仅模拟审核门槛输入，不能将此记录复制为正式人工审核。源文件仍是pending。
        sources = [s.model_copy(update={'review': HumanReview(reviewer='SYNTHETIC_TEST_ONLY',
            reviewed_at='2026-12-26T00:00:00Z', note='隔离冒烟模拟字段；不代表真实人工审核，严禁发布到正式库。')}) for s in sources]
        build = IndexBuilder(database, folder / 'index', embedder).build(sources, ROOT)
    else:
        build = None
    retriever = Retriever(database, folder / 'index', embedder)
    entries = []
    for query in QUERIES:
        start = time.perf_counter()
        context = retriever.search(query, concepts=['K30'])
        cited = validate_citations(database, [d.id for d in context.documents], context)
        entries.append({'query': query, 'index_version': context.index_version, 'scores': context.scores,
            'dense_ids': context.dense_ids, 'lexical_ids': context.lexical_ids,
            'citations': [{'id': d.id, 'locator': d.locator} for d in context.documents],
            'validated_citations': len(cited), 'elapsed_ms': round((time.perf_counter() - start) * 1000, 1)})
    vector = embedder.query(QUERIES[0])
    atomic_json(folder / f'{mode}.json', {'build': build, 'queries': entries, 'dimension': len(vector),
        'squared_norm': sum(x*x for x in vector), 'device': 'cpu', 'pid': os.getpid()})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--worker', choices=['build', 'restart'])
    parser.add_argument('--folder', type=Path)
    args = parser.parse_args()
    if args.worker:
        folder = args.folder.resolve()
        if not folder.is_relative_to(ROOT / '.tools'):
            raise SystemExit('隔离冒烟路径必须位于项目.tools。')
        worker(folder, args.worker)
        return
    folder = ROOT / '.tools' / ('knowledge_smoke_' + uuid4().hex)
    folder.mkdir(parents=True)
    evidence = ROOT / 'docs/04_development/evidence/step4_3'
    env = dict(os.environ, PYTHONUTF8='1', HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1',
               HF_DATASETS_OFFLINE='1', DEEPSEEK_API_KEY='')
    for mode in ('build', 'restart'):
        with (evidence / f'real_embedding_{mode}.log').open('w', encoding='utf-8') as log:
            subprocess.run([sys.executable, str(Path(__file__).resolve()), '--worker', mode, '--folder', str(folder)],
                           stdout=log, stderr=subprocess.STDOUT, env=env, check=True, timeout=180)
    first = json.loads((folder / 'build.json').read_text(encoding='utf-8'))
    restarted = json.loads((folder / 'restart.json').read_text(encoding='utf-8'))
    assert first['pid'] != restarted['pid']
    assert [q['scores'] for q in first['queries']] == [q['scores'] for q in restarted['queries']]
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    env.update(APP_PORT=str(port), DATABASE_PATH=str(folder / 'smoke.sqlite3'), VECTOR_STORE_PATH=str(folder / 'index'))
    requests = []
    with (evidence / 'knowledge_http_server.log').open('w', encoding='utf-8') as log:
        process = subprocess.Popen([sys.executable, str(ROOT / 'scripts/run_backend.py')], env=env,
                                   stdout=log, stderr=subprocess.STDOUT)
        try:
            base = f'http://127.0.0.1:{port}/api/v1'
            deadline = time.monotonic() + 20
            while True:
                try:
                    with urlopen(base + '/health', timeout=1):
                        break
                except (URLError, TimeoutError):
                    if process.poll() is not None or time.monotonic() > deadline:
                        raise RuntimeError('隔离HTTP服务未启动')
                    time.sleep(0.15)
            ids = [item['id'] for item in first['queries'][0]['citations']]
            for path in ['/graph'] + ['/chunks/' + key for key in ids] + ['/home']:
                with urlopen(base + path, timeout=5) as response:
                    body = json.load(response)
                    assert response.status == 200
                    if path == '/graph':
                        assert len(body['nodes']) == 42 and body['edges'] == []
                        assert any(n['chunks'] for n in body['nodes'])
                    requests.append({'path': path, 'status': response.status})
        finally:
            process.terminate()
            process.wait(timeout=10)
    atomic_json(evidence / 'real_knowledge_smoke.json', {'isolated': True,
        'review_mode': 'SYNTHETIC_TEST_ONLY; source remains pending; no production publication',
        'offline_model_load': True, 'folder': folder.relative_to(ROOT).as_posix(),
        'build': first, 'restart': restarted, 'restart_same_results': True, 'http': requests})
    print(json.dumps({'chunks': first['build']['chunks'], 'dimension': first['dimension'],
        'restart_same_results': True, 'queries': len(first['queries']), 'http_requests': len(requests)}))


if __name__ == '__main__':
    main()
