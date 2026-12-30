"""A–F 六组消融与 60 规划 / 30 问题评测运行器。

严格区分：
- --mode isolated-smoke：零付费、隔离夹具小样本验证 harness/评分器/日志落盘，严禁将夹具结果冒充真实模型评测；
  所有 60 项真实付费规划任务与 30 项独立问答任务在正式统计中均如实标记为 NOT_RUN（缺测）。
- --mode paid-batch --allow-paid：仅在用户明确授权预算并本地配置 DeepSeek Key 后执行真实批量实验。
严禁在任何模式下修改 eval/knowledge_holdout/v1.pending.json 或用其调参。
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
import tempfile
from time import monotonic

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
sys.path.insert(0, str(ROOT))

from app.agents.reviewer import reviewed_ports
from app.agents.workflow import Ports, Snapshot, invoke_workflow
from app.db.database import Database
from app.rag.retrieval import RetrievalContext
from app.schemas.business import ProfileInput, RunContext
from app.schemas.knowledge import ChunkDocument
from app.services.profile import ProfileService
from eval.scorer import (
    aggregate_planning_group,
    estimate_paid_batch_cost,
    score_knowledge_batch,
    score_planning_record,
)


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_holdout_seal() -> dict:
    seal = json.loads((ROOT / 'eval/knowledge_holdout/seal.json').read_text(encoding='utf-8'))
    mismatches = []
    for rel, expected in seal['files'].items():
        actual = sha256_file(ROOT / rel)
        if actual != expected:
            mismatches.append(rel)
    if mismatches:
        raise RuntimeError(f'冻结评测集或检索代码哈希漂移：{mismatches}')
    return {
        'seal_verified': True,
        'status': seal['status'],
        'item_count': seal['item_count'],
        'used_for_tuning': seal['used_for_tuning'],
        'evaluated': seal['evaluated'],
    }


def run_isolated_smoke_task(profile: dict, group: dict, published_edges: list[tuple[str, str]]) -> dict:
    """隔离夹具小样本运行器：验证各组独立开关与未后处理原始评分链路，绝不伪造真实 LLM 结论。"""
    start = monotonic()
    with tempfile.TemporaryDirectory(prefix='dt_eval_smoke_') as tmp:
        db_path = Path(tmp) / 'eval_smoke.sqlite3'
        database = Database(db_path)
        database.initialize()
        with database.transaction(write=True) as db:
            for src, dst in published_edges:
                db.execute("INSERT INTO edge(src,dst,kind) VALUES(?,?,'requires_before')", (src, dst))
            doc = ChunkDocument(
                id='smoke_chunk_1', source_id='smoke', title='隔离测试片段', version='v1',
                locator='L1', body='反向传播使用链式法则计算梯度。', license_note='ISOLATED_SMOKE_ONLY',
                concepts=['K06', 'K29', 'K30'],
            )
            db.execute('INSERT INTO chunk VALUES(?,?,?,?,?,?,?)',
                       (doc.id, doc.title, doc.version, doc.locator, doc.body, doc.license_note, 'eval_smoke'))
            for cid in doc.concepts:
                db.execute('INSERT INTO tag VALUES(?,?)', (doc.id, cid))
        ProfileService(database).save(ProfileInput(goal=profile['goal'], days=profile['days'], minutes=profile['minutes']))
        with database.transaction() as db:
            rev = db.execute('SELECT rev FROM profile WHERE id=1').fetchone()[0]

        ctx_doc = RetrievalContext('eval_smoke', (doc,), ((doc.id, 0.03),), (doc.id,), (doc.id,))
        budget = int(profile['minutes'])
        days = int(profile['days'])
        # 按开关构造未经统一后处理的对照草稿（仅用于验证 harness 不会抹平组间差异，非真实模型能力证明）：
        # - A/B 无 KG 开关时，隔离夹具故意省略前置 K06；
        # - C 有 KG 无画像开关时，安排基础顺序但可能忽略薄弱点或首稿超预算；
        # - E 开启评审但不允许返工时，首稿超预算 10 分钟会被直接拒绝为 failed；
        # - F 开启评审且允许 1 次返工时，首稿超 10 分钟经单次修订回落至预算内通过。
        if not group['multi_agent_review']:
            tasks = []
            if group['kg']:
                tasks.append({'id': f"{profile['id']}_{group['id']}_k06", 'concept': 'K06', 'minutes': min(20, budget), 'criterion': '隔离夹具：前置复习'})
            if group['profile_evidence'] and profile['expected_weak_concepts']:
                weak = profile['expected_weak_concepts'][0]
                if all(t['concept'] != weak for t in tasks):
                    tasks.append({'id': f"{profile['id']}_{group['id']}_weak", 'concept': weak, 'minutes': min(20, budget), 'criterion': '隔离夹具：薄弱点补习'})
            tasks.append({'id': f"{profile['id']}_{group['id']}_goal", 'concept': profile['goal'], 'minutes': budget + (10 if not group['kg'] else 0), 'criterion': '隔离夹具：目标任务'})
            raw_plan = {'reason': f"ISOLATED_SMOKE_FIXTURE group={group['id']}", 'days': [{'day': 1, 'tasks': tasks}], 'deferred': []}
            status = 'ready'
            revision = 0
            failure_reason = ''
        else:
            def plan_fn(state):
                rev_no = int(state.get('revision', 0))
                if rev_no == 0:
                    # 首稿故意超出 10 分钟以检验 E（不返工失败）与 F（返工 1 次合规）的开关隔离。
                    return {
                        'reason': f"ISOLATED_SMOKE_FIXTURE group={group['id']} rev=0",
                        'days': [{'day': 1, 'tasks': [
                            {'id': f"{profile['id']}_{group['id']}_k06", 'concept': 'K06', 'minutes': max(10, budget // 2), 'criterion': '先修复习'},
                            {'id': f"{profile['id']}_{group['id']}_k30", 'concept': 'K30', 'minutes': budget - max(10, budget // 2) + 10, 'criterion': '超预算拓展'},
                        ]}],
                        'deferred': [],
                    }
                if not group['allow_revision']:
                    return {
                        'reason': f"ISOLATED_SMOKE_FIXTURE group={group['id']} no_revision",
                        'days': [{'day': 1, 'tasks': [
                            {'id': f"{profile['id']}_{group['id']}_k06", 'concept': 'K06', 'minutes': budget + 10, 'criterion': '不返工仍超时'},
                        ]}],
                        'deferred': [],
                    }
                # F 组修订：将超额 10 分钟移至 deferred，必要先修与目标按预算拆日。
                day1_k06 = min(15, budget)
                day1_k29 = min(15, max(0, budget - day1_k06))
                d1_tasks = [{'id': f"{profile['id']}_{group['id']}_k06", 'concept': 'K06', 'minutes': day1_k06, 'criterion': '链式法则复习'}]
                if day1_k29 > 0:
                    d1_tasks.append({'id': f"{profile['id']}_{group['id']}_k29", 'concept': 'K29', 'minutes': day1_k29, 'criterion': '计算图复习'})
                plan_days = [{'day': 1, 'tasks': d1_tasks}]
                if days >= 2 and day1_k29 == 0:
                    plan_days.append({'day': 2, 'tasks': [
                        {'id': f"{profile['id']}_{group['id']}_k29", 'concept': 'K29', 'minutes': min(15, budget), 'criterion': '计算图复习'},
                        {'id': f"{profile['id']}_{group['id']}_k30", 'concept': 'K30', 'minutes': max(1, budget - min(15, budget)), 'criterion': '反向传播练习'},
                    ]})
                elif days >= 2:
                    plan_days.append({'day': 2, 'tasks': [
                        {'id': f"{profile['id']}_{group['id']}_k30", 'concept': 'K30', 'minutes': min(30, budget), 'criterion': '反向传播练习'},
                    ]})
                return {
                    'reason': f"ISOLATED_SMOKE_FIXTURE group={group['id']} rev=1",
                    'days': plan_days,
                    'deferred': [{'id': f"{profile['id']}_{group['id']}_ext", 'concept': 'K30', 'minutes': 10, 'criterion': '选学拓展'}],
                }

            base = Ports(
                lambda s: {'action': 'proceed', 'evidence_ids': list(s['snapshot']['evidence_ids']), 'summary': 'ISOLATED_SMOKE'},
                plan_fn,
                lambda s: {'title': 'ISOLATED_SMOKE', 'claims': [{'text': '反向传播使用链式法则。', 'refs': ['smoke_chunk_1']}]},
                lambda s: {'decision': 'reject', 'issues': ['unused']},
            )
            guarded = reviewed_ports(
                base, database, lambda _s: ctx_doc,
                lambda _p: {'claims': [{'claim_no': 1, 'supported': True, 'difficulty': 'appropriate', 'reason': 'ISOLATED_SMOKE'}]},
            )
            if not group['allow_revision']:
                # E 组关闭返工：评审若要求修订即直接拒绝，禁止二次规划。
                orig_rev = guarded.reviewer
                def no_rework_reviewer(st):
                    rv = orig_rev(st)
                    if rv.decision in ('revise_plan', 'revise_content'):
                        return rv.model_copy(update={'decision': 'reject'})
                    return rv
                guarded = Ports(guarded.diagnosis, guarded.planner, guarded.tutor, no_rework_reviewer)

            snap = Snapshot(
                run_id=f"smoke_{profile['id']}_{group['id']}",
                base_rev=rev,
                context=RunContext(
                    kind='plan', goal=profile['goal'], days=days, minutes=budget,
                    schedule_date=datetime.now(timezone.utc).date().isoformat(),
                    index_version='eval_smoke', concept=profile['goal'],
                ),
            )
            wf = invoke_workflow(guarded, snap)
            status = 'ready' if wf['status'] == 'draft_ready' else 'failed'
            raw_plan = wf['plan'].model_dump() if wf.get('plan') is not None else None
            revision = int(wf.get('revision', 0))
            failure_reason = '' if status == 'ready' else '; '.join(wf['review'].issues) if wf.get('review') else wf['status']

    elapsed_ms = max(1, round((monotonic() - start) * 1000))
    scored = score_planning_record(
        profile, raw_plan, status=status, published_edges=published_edges,
        elapsed_ms=elapsed_ms, token_usage=None,
    )
    return {
        'mode': 'isolated_harness_smoke',
        'is_real_llm': False,
        'profile_id': profile['id'],
        'group': group['id'],
        'switches': {k: group[k] for k in ('rag', 'kg', 'profile_evidence', 'multi_agent_review', 'allow_revision')},
        'revision': revision,
        'status': status,
        'failure_reason': failure_reason,
        'raw_output': raw_plan,
        'elapsed_ms': elapsed_ms,
        'token_usage': None,
        'score': scored,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description='DeepTutor 消融与评测运行器（默认仅隔离小样本，真实批量须显式授权）。')
    parser.add_argument('--mode', choices=['isolated-smoke', 'paid-batch'], default='isolated-smoke')
    parser.add_argument('--allow-paid', action='store_true')
    parser.add_argument('--out-dir', type=Path, default=Path('eval/results/isolated_smoke_v1'))
    args = parser.parse_args()

    if args.mode == 'paid-batch':
        if not args.allow_paid:
            raise SystemExit('真实付费批量实验必须先核对费用估算并显式传入 --allow-paid，当前已中止。')
        raise SystemExit('真实付费批量实验仍待用户授权预算、本地填写 Key 及 30 题人工金标准核验后启用。')

    profiles_path = ROOT / 'eval/planning_profiles/v1.json'
    config_path = ROOT / 'eval/ablation_config.v1.json'
    profiles_doc = json.loads(profiles_path.read_text(encoding='utf-8'))
    config_doc = json.loads(config_path.read_text(encoding='utf-8'))
    seal_check = verify_holdout_seal()
    cost_estimate = estimate_paid_batch_cost(config_doc, profiles_count=len(profiles_doc['profiles']))

    # 仅使用当前已人工核验发布的 2 条先修边（K06->K30, K29->K30）。
    published_edges = [('K06', 'K30'), ('K29', 'K30')]
    smoke_profile_ids = {'P02', 'P04'}  # 小样本：2 画像 × 6 组 = 12 次隔离 harness 烟测
    out_dir = (ROOT / args.out_dir).resolve()
    if not out_dir.is_relative_to(ROOT):
        raise SystemExit('输出路径必须位于项目目录内。')
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. 运行隔离小样本（12 次）并保留其余 48 槽位及全部 60 项真实付费任务为 NOT_RUN。
    smoke_records = []
    planning_60_real_matrix = []
    for group in config_doc['groups']:
        for profile in profiles_doc['profiles']:
            planning_60_real_matrix.append({
                'mode': 'real_paid_batch',
                'is_real_llm': True,
                'profile_id': profile['id'],
                'group': group['id'],
                'input_versions': {
                    'profiles': profiles_doc['dataset_version'],
                    'profiles_sha256': sha256_file(profiles_path),
                    'config': config_doc['config_version'],
                    'config_sha256': sha256_file(config_path),
                },
                'status': 'NOT_RUN',
                'reason': '真实付费批量调用尚未授权（缺测）',
                'raw_output': None,
                'token_usage': None,
                'elapsed_ms': None,
                'score': None,
            })
            if profile['id'] in smoke_profile_ids:
                rec = run_isolated_smoke_task(profile, group, published_edges)
                rec['input_versions'] = {
                    'profiles': profiles_doc['dataset_version'],
                    'profiles_sha256': sha256_file(profiles_path),
                    'config': config_doc['config_version'],
                    'config_sha256': sha256_file(config_path),
                }
                smoke_records.append(rec)

    # 2. 30 题独立知识问答矩阵：全量标记 NOT_RUN（不读取未审核答案作为正式成绩，不调参）。
    qa_30_matrix = [
        {
            'item_no': i,
            'dataset': 'eval/knowledge_holdout/v1.pending.json',
            'status': 'NOT_RUN',
            'reason': '待人工逐题核验金标准且待付费模型授权（缺测）',
            'hit_at_5': None,
            'answer_correct': None,
            'citation_valid': None,
            'token_usage': None,
            'elapsed_ms': None,
        }
        for i in range(1, 31)
    ]

    smoke_by_group = {}
    real_by_group = {}
    for group in config_doc['groups']:
        gid = group['id']
        g_smoke = [r['score'] for r in smoke_records if r['group'] == gid]
        smoke_by_group[gid] = aggregate_planning_group(g_smoke, fixed_denominator=len(profiles_doc['profiles']))
        g_real = [r for r in planning_60_real_matrix if r['group'] == gid]
        real_by_group[gid] = aggregate_planning_group(g_real, fixed_denominator=len(profiles_doc['profiles']))

    qa_summary = score_knowledge_batch(qa_30_matrix, fixed_denominator=30)

    (out_dir / 'isolated_smoke_12.jsonl').write_text(
        '\n'.join(json.dumps(r, ensure_ascii=False) for r in smoke_records) + '\n', encoding='utf-8'
    )
    (out_dir / 'real_planning_60_status.jsonl').write_text(
        '\n'.join(json.dumps(r, ensure_ascii=False) for r in planning_60_real_matrix) + '\n', encoding='utf-8'
    )
    (out_dir / 'real_knowledge_30_status.jsonl').write_text(
        '\n'.join(json.dumps(r, ensure_ascii=False) for r in qa_30_matrix) + '\n', encoding='utf-8'
    )
    summary = {
        'generated_at': datetime.now(timezone.utc).isoformat(),
        'paid_calls': 0,
        'input_versions': {
            'profiles_version': profiles_doc['dataset_version'],
            'profiles_sha256': sha256_file(profiles_path),
            'profiles_count': len(profiles_doc['profiles']),
            'ablation_config_version': config_doc['config_version'],
            'ablation_config_sha256': sha256_file(config_path),
            'groups_count': len(config_doc['groups']),
        },
        'holdout_seal': seal_check,
        'isolated_harness_smoke_12': {
            'note': '仅验证 A–F 开关、评分器、N/A 口径与日志落盘；使用隔离夹具，严禁当作真实 LLM 评测结论。',
            'profiles_used': sorted(smoke_profile_ids),
            'total_smoke_runs': len(smoke_records),
            'by_group': smoke_by_group,
        },
        'real_paid_planning_60': {
            'status': 'NOT_RUN',
            'executed': 0,
            'fixed_denominator': 60,
            'by_group': real_by_group,
        },
        'real_paid_knowledge_30': qa_summary,
        'paid_batch_cost_estimate': cost_estimate,
    }
    (out_dir / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({
        'paid_calls': 0,
        'seal_verified': seal_check['seal_verified'],
        'isolated_smoke_runs': len(smoke_records),
        'real_planning_60_executed': 0,
        'real_knowledge_30_executed': 0,
        'combined_conservative_peak_usd': cost_estimate['combined_conservative_peak_usd'],
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
