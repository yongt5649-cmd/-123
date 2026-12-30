"""独立进程/真实HTTP/重启冒烟：合成数据仅写.tools隔离库，不污染正式档案。"""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.db.database import Database
from app.repositories.questions import import_questions
from app.schemas.business import QuestionPayload, QuestionRecord


def main():
    out = ROOT / 'docs/04_development/evidence/step4_2'
    out.mkdir(parents=True, exist_ok=True)
    target = ROOT / '.tools' / f'smoke_business_{uuid4().hex}.sqlite3'
    database = Database(target)
    init = database.initialize()
    with database.transaction(write=True) as db:
        import_questions(db, [QuestionRecord(id='smoke_unverified', main='K06', verified=False,
            payload=QuestionPayload(prompt='隔离冒烟练习：y=(2x+1)^2，求dy/dx。',
                options={'A': '2(2x+1)', 'B': '4(2x+1)'}, answer='B',
                causes={'A': 'missing_inner'}, explanation='外层导数2(2x+1)乘内层导数2。本题未人工核验，不计正式成绩。'))])
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = f'http://127.0.0.1:{port}/api/v1'
    env = dict(os.environ, DATABASE_PATH=str(target), APP_HOST='127.0.0.1', APP_PORT=str(port), DEEPSEEK_API_KEY='')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    entries = []

    def request(method, path, body=None, key=None):
        headers = {'Content-Type': 'application/json'}
        if key:
            headers['Idempotency-Key'] = key
        req = urllib.request.Request(base + path, method=method,
            data=json.dumps(body).encode('utf-8') if body is not None else None, headers=headers)
        try:
            response = opener.open(req, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            value = json.load(response)
            entries.append({'method': method, 'path': path, 'status': response.status, 'response': value})
            return response.status, value

    process = None
    logs = []

    def start(suffix):
        log = (out / f'business_server_{suffix}.log').open('w', encoding='utf-8')
        logs.append(log)
        child = subprocess.Popen([sys.executable, str(ROOT / 'scripts/run_backend.py')], cwd=ROOT, env=env,
            stdout=log, stderr=subprocess.STDOUT, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            if child.poll() is not None:
                raise RuntimeError(f'隔离服务启动失败，查看business_server_{suffix}.log')
            try:
                with opener.open(base + '/health', timeout=0.5) as response:
                    if response.status == 200:
                        return child
            except (OSError, urllib.error.URLError):
                time.sleep(0.1)
        child.terminate()
        child.wait(timeout=5)
        raise TimeoutError('隔离服务启动超时')

    try:
        process = start('before_restart')
        assert request('GET', '/home')[1]['profile'] is None
        assert request('PUT', '/profile', {'goal': 'K30', 'days': 1, 'minutes': 0})[0] == 422
        profile = {'goal': 'K30', 'days': 1, 'minutes': 60}
        assert request('PUT', '/profile', profile)[1] == {'rev': 1}
        paper = request('POST', '/papers', {'kind': 'practice', 'concept': 'K06'}, 'paper')[1]
        answer = {'qid': paper['items'][0]['id'], 'choice': 'A'}
        result = request('POST', f'/papers/{paper["id"]}/answers', answer, 'answer')[1]
        assert not result['counted'] and result['next'] == 'practice_only'
        assert request('POST', f'/papers/{paper["id"]}/answers', answer, 'new-key')[1] == result
        assert request('POST', f'/papers/{paper["id"]}/answers', answer | {'choice': 'B'}, 'conflict')[0] == 409
        assert request('POST', '/papers', {'kind': 'initial', 'concept': 'K30'}, 'initial')[0] == 409
        process.terminate()
        process.wait(timeout=5)
        process = start('after_restart')
        home = request('GET', '/home')[1]
        assert home['profile'] == profile and all(stat['answered'] == 0 for stat in home['stats'])
        assert request('POST', f'/papers/{paper["id"]}/answers', answer, 'after-restart')[1] == result
        report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'isolated': True,
                  'data_mode': 'synthetic_unverified_practice_only', 'database': str(target.relative_to(ROOT)),
                  'init': init, 'restart_verified': True, 'entries': entries}
        (out / 'http_business_smoke.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print('HTTP business smoke passed; isolated requests:', len(entries), '; restart persistence verified.')
    finally:
        if process is not None and process.poll() is None:
            process.terminate()
            process.wait(timeout=5)
        for log in logs:
            log.close()


if __name__ == '__main__':
    main()
