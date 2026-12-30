"""设计基线审计，仅在内存建库；不运行任何模型或写业务库。"""
from pathlib import Path
import collections
import csv
import graphlib
import hashlib
import json
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs/03_design/attachments_v1/design'
OUT = ROOT / 'docs/04_development/evidence'

def rows(name):
    with (BASE / name).open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.DictReader(stream))

def audit():
    nodes, edges = rows('concepts.csv'), rows('edges.csv')
    ids = {n['id'] for n in nodes}
    keys = [(e['src'], e['dst'], e['kind']) for e in edges]
    prereqs = {k: set() for k in ids}
    for e in edges:
        if e['kind'] == 'requires_before':
            prereqs[e['dst']].add(e['src'])
    order = list(graphlib.TopologicalSorter({k: sorted(prereqs[k]) for k in sorted(prereqs)}).static_order())
    def ancestors(k):
        found = set()
        def visit(v):
            for a in prereqs[v]:
                if a not in found:
                    found.add(a)
                    visit(a)
        visit(k)
        return sorted(found)
    db = sqlite3.connect(':memory:')
    db.executescript((BASE / 'schema.sql').read_text(encoding='utf-8'))
    db.executemany('INSERT INTO concept VALUES(:id,:chapter,:name)', nodes)
    db.executemany('INSERT INTO edge VALUES(:src,:dst,:kind)', edges)
    objects = collections.defaultdict(list)
    for kind, name in db.execute("SELECT type,name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'"):
        objects[kind].append(name)
    probes = []
    def probe(label, sql, rejected):
        db.execute('SAVEPOINT probe')
        try:
            db.execute(sql)
            actual = False
        except sqlite3.IntegrityError:
            actual = True
        finally:
            db.execute('ROLLBACK TO probe')
            db.execute('RELEASE probe')
        probes.append({'name': label, 'rejected': actual, 'expected_rejected': rejected, 'matched': actual == rejected})
    probe('invalid foreign key', "INSERT INTO profile VALUES(1,'missing',1,60,0)", True)
    probe('zero minutes', "INSERT INTO profile VALUES(1,'K30',1,0,0)", True)
    probe('duplicate edge', "INSERT INTO edge VALUES('K01','K02','requires_before')", True)
    probe('self edge', "INSERT INTO edge VALUES('K01','K01','related')", True)
    probe('invalid relation', "INSERT INTO edge VALUES('K01','K02','bad')", True)
    # 业务规则不全由 DDL 保障：下列探针明确记录数据库允许的缺口。
    probe('prerequisite cycle accepted by DDL', "INSERT INTO edge VALUES('K02','K01','requires_before')", False)
    db.execute("INSERT INTO question VALUES('q','K06','{}',1)")
    db.execute("INSERT INTO question VALUES('u','K06','{}',0)")
    db.execute("INSERT INTO paper VALUES('p','practice','[]','now')")
    probe('unverified answer rejected', "INSERT INTO attempt(paper_id,qid,choice,correct,submitted) VALUES('p','u','A',0,'now')", True)
    probe('non-member answer accepted by DDL', "INSERT INTO attempt(paper_id,qid,choice,correct,submitted) VALUES('p','q','A',0,'now')", False)
    db.execute("INSERT INTO attempt(paper_id,qid,choice,correct,submitted) VALUES('p','q','A',0,'now')")
    probe('duplicate answer', "INSERT INTO attempt(paper_id,qid,choice,correct,submitted) VALUES('p','q','A',0,'now')", True)
    probe('immutable update', "UPDATE attempt SET correct=1", True)
    probe('attempt deletion accepted by DDL', "DELETE FROM attempt", False)
    probe('invalid question JSON accepted by DDL', "INSERT INTO question VALUES('bad','K06','invalid-json',1)", False)
    probe('invalid run state accepted by DDL', "INSERT INTO run VALUES('bad','bad',0,'invalid','{}',0,'now',NULL)", False)
    db.execute("INSERT INTO run VALUES('r','r',0,'ready','{}',0,'now',NULL)")
    db.execute("INSERT INTO run VALUES('r2','r2',0,'ready','{}',0,'now',NULL)")
    db.execute("INSERT INTO plan VALUES('a',NULL,'r','active','{}')")
    probe('single active plan', "INSERT INTO plan VALUES('b','a','r2','active','{}')", True)
    probe('revision limit', "UPDATE run SET revision=2", True)
    api = json.loads((BASE / 'openapi.json').read_text(encoding='utf-8'))
    operations = []
    for path, methods in api['paths'].items():
        for method, op in methods.items():
            body = op.get('requestBody', {}).get('content', {}).get('application/json', {}).get('schema', {})
            operations.append({'method': method.upper(), 'path': path, 'summary': op['summary'],
                               'input': body, 'responses': op['responses'], 'parameters': op['parameters']})
    manifest = json.loads((OUT / 'source_manifest.json').read_text(encoding='utf-8'))
    result = {
        'python': sys.version, 'sqlite': sqlite3.sqlite_version,
        'source_hashes_unchanged': all(hashlib.sha256((ROOT / x['path']).read_bytes()).hexdigest() == x['sha256'] for x in manifest),
        'database_objects': dict(objects), 'foreign_key_check': db.execute('PRAGMA foreign_key_check').fetchall(),
        'probes': probes, 'all_probe_expectations_matched': all(p['matched'] for p in probes),
        'graph': {'nodes': len(nodes), 'edges': len(edges), 'kinds': dict(collections.Counter(e['kind'] for e in edges)),
                  'chapters': dict(collections.Counter(n['chapter'] for n in nodes)),
                  'duplicate_ids': len(nodes) - len(ids), 'duplicate_edges': len(keys) - len(set(keys)),
                  'invalid_endpoints': [e for e in edges if e['src'] not in ids or e['dst'] not in ids],
                  'self_edges': [e for e in edges if e['src'] == e['dst']],
                  'isolated': sorted(ids - {v for e in edges for v in [e['src'], e['dst']]}),
                  'prerequisite_dag': len(order) == len(ids), 'topological_order': order,
                  'K30_ancestors': ancestors('K30'), 'review_status': 'candidate_not_verified'},
        'api': {'openapi': api['openapi'], 'servers': api['servers'], 'paths': len(api['paths']),
                'operations': operations,
                'all_post_idempotency_headers': all(any(p['name'] == 'Idempotency-Key' and p['required'] for p in o['parameters']) for o in operations if o['method'] == 'POST')}
    }
    (OUT / 'design_audit.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: v for k, v in result.items() if k not in ['api', 'probes']}, ensure_ascii=False, indent=2))
    db.close()
    if not result['source_hashes_unchanged'] or not result['all_probe_expectations_matched']:
        raise AssertionError('原件哈希或数据库探针结果与预期不一致，检查审计记录')

if __name__ == '__main__':
    audit()
