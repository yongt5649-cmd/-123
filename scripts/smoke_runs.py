"""Step 4.4-04 独立进程真实 HTTP 与重启中断冒烟：仅写 .tools 隔离库，零付费请求。"""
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
from app.repositories.common import dump, now
from app.schemas.business import RunContext


def main() -> None:
    out = ROOT / 'docs/04_development/evidence/step4_4_04'
    out.mkdir(parents=True, exist_ok=True)
    target = ROOT / '.tools' / f'smoke_runs_{uuid4().hex}.sqlite3'
    database = Database(target)
    init = database.initialize()

    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = f'http://127.0.0.1:{port}/api/v1'
    env = dict(os.environ, DATABASE_PATH=str(target), APP_HOST='127.0.0.1', APP_PORT=str(port),
               DEEPSEEK_API_KEY='', DEEPSEEK_MODEL='')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    entries: list[dict] = []

    def request(method: str, path: str, body=None, key: str | None = None):
        headers = {'Content-Type': 'application/json'}
        if key:
            headers['Idempotency-Key'] = key
        req = urllib.request.Request(
            base + path,
            method=method,
            data=json.dumps(body).encode('utf-8') if body is not None else None,
            headers=headers,
        )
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

    def start(suffix: str):
        log = (out / f'runs_server_{suffix}.log').open('w', encoding='utf-8')
        logs.append(log)
        child = subprocess.Popen(
            [sys.executable, str(ROOT / 'scripts/run_backend.py')],
            cwd=ROOT,
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
        )
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            if child.poll() is not None:
                raise RuntimeError(f'隔离服务启动失败，查看 runs_server_{suffix}.log')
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
        # 1. 启动前注入一条模拟崩溃遗留的 queued 任务，验证新进程启动时标为 interrupted 且零付费重跑。
        with database.transaction(write=True) as db:
            db.execute("INSERT INTO profile(id,goal,days,minutes,rev) VALUES(1,'K30',3,60,1)")
            legacy_ctx = RunContext(kind='plan', goal='K30', days=3, minutes=60, schedule_date='2026-12-26', concept='K30')
            db.execute(
                "INSERT INTO run(id,request_key,base_rev,state,snapshot,revision,started,ended) "
                "VALUES('run_pre_restart','req_pre_restart',1,'queued',?,0,?,NULL)",
                (dump(legacy_ctx), now()),
            )

        process = start('boot_and_recover')
        st_rec, rec = request('GET', '/runs/run_pre_restart')
        assert st_rec == 200 and rec['state'] == 'interrupted' and rec['result_id'] == ''

        # 2. POST /runs 202 + 同键幂等 + 异内容 409 + 未授权 allow_paid=False 零网络拦截。
        payload = {'kind': 'plan', 'concept': 'K30', 'trigger_id': ''}
        st1, created1 = request('POST', '/runs', payload, 'smoke-run-key')
        st2, created2 = request('POST', '/runs', payload, 'smoke-run-key')
        assert st1 == 202 and st2 == 202 and created1 == created2
        st_conf, conf = request('POST', '/runs', {'kind': 'lesson', 'concept': 'K30', 'trigger_id': ''}, 'smoke-run-key')
        assert st_conf == 409 and conf['code'] == 'IDEMPOTENCY_CONFLICT'

        run_id = created1['run_id']
        deadline = time.monotonic() + 8
        final_run = None
        while time.monotonic() < deadline:
            st_poll, data = request('GET', f'/runs/{run_id}')
            assert st_poll == 200
            if data['state'] in ('ready', 'needs_input', 'failed', 'timeout', 'interrupted'):
                final_run = data
                break
            time.sleep(0.05)
        assert final_run is not None and final_run['state'] == 'failed' and final_run['result_id'] == ''
        assert any('PAID_CALL_NOT_AUTHORIZED' in e['reason'] for e in final_run['events'])

        st_l404, l404 = request('GET', '/lessons/missing_lesson')
        assert st_l404 == 404 and l404['code'] == 'LESSON_NOT_FOUND'

        # 3. 进程重启后历史终态与事件完整保留。
        process.terminate()
        process.wait(timeout=5)
        process = start('after_restart')
        st_after, after = request('GET', f'/runs/{run_id}')
        assert st_after == 200 and after == final_run

        report = {
            'checked_at': datetime.now(timezone.utc).isoformat(),
            'isolated': True,
            'paid_calls': 0,
            'database': str(target.relative_to(ROOT)),
            'init': init,
            'restart_interrupted_verified': True,
            'restart_persistence_verified': True,
            'entries_count': len(entries),
        }
        (out / 'http_runs_smoke.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print(json.dumps(report, ensure_ascii=False))
    finally:
        if process is not None and process.poll() is None:
            process.terminate()
            process.wait(timeout=5)
        for log in logs:
            log.close()


if __name__ == '__main__':
    main()
