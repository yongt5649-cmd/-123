"""验证 eval/ 10 组模拟画像（5 对单变量对照）、A–F 独立开关、固定分母/N/A 评分器与费用估算。"""
import json
import sys

from app.core.settings import PROJECT_ROOT

sys.path.insert(0, str(PROJECT_ROOT))
from eval.scorer import (
    aggregate_planning_group,
    estimate_paid_batch_cost,
    score_knowledge_batch,
    score_planning_record,
)


def test_ten_profiles_form_five_controlled_pairs():
    doc = json.loads((PROJECT_ROOT / 'eval/planning_profiles/v1.json').read_text(encoding='utf-8'))
    profiles = doc['profiles']
    assert len(profiles) == 10
    assert len({p['id'] for p in profiles}) == 10
    pairs = {}
    for p in profiles:
        pairs.setdefault(p['pair_id'], []).append(p)
    assert len(pairs) == 5
    assert all(len(items) == 2 and {i['variant'] for i in items} == {'control', 'treatment'} for items in pairs.values())
    # 验证 F 组要求覆盖的两条复测分支（resume 与 basic）均包含在画像集中。
    branches = {p['requires_branch'] for p in profiles}
    assert {'resume', 'basic', 'adjust'} <= branches


def test_ablation_switches_are_cumulative_and_no_uniform_postprocessing():
    cfg = json.loads((PROJECT_ROOT / 'eval/ablation_config.v1.json').read_text(encoding='utf-8'))
    assert cfg['uniform_postprocessing'] is False
    groups = {g['id']: g for g in cfg['groups']}
    assert list(groups) == ['A', 'B', 'C', 'D', 'E', 'F']
    flags = ['rag', 'kg', 'profile_evidence', 'multi_agent_review', 'allow_revision']
    counts = [sum(bool(groups[g][f]) for f in flags) for g in 'ABCDEF']
    assert counts == [0, 1, 2, 3, 4, 5]


def test_scorer_na_and_fixed_denominator_rules():
    profile_no_weak = {
        'id': 'P01', 'pair_id': 'PAIR_1', 'goal': 'K30', 'days': 2, 'minutes': 60,
        'completed_tasks': [], 'attempts': [{'qid': 'q1', 'main': 'K06', 'correct': True, 'cause': ''}],
        'expected_weak_concepts': [],
    }
    plan_ok = {
        'reason': 'ok',
        'days': [{'day': 1, 'tasks': [
            {'id': 't1', 'concept': 'K29', 'minutes': 20, 'criterion': 'c'},
            {'id': 't2', 'concept': 'K30', 'minutes': 40, 'criterion': 'c'},
        ]}],
        'deferred': [],
    }
    rec_ok = score_planning_record(
        profile_no_weak, plan_ok, status='ready',
        published_edges=[('K06', 'K30'), ('K29', 'K30')], elapsed_ms=120,
        token_usage={'prompt_tokens': 10, 'completion_tokens': 5, 'total_tokens': 15},
    )
    assert rec_ok['valid_budget_compliant'] is True
    assert rec_ok['prereq_satisfaction_rate'] == 1.0
    assert rec_ok['weak_coverage_rate'] is None  # 无薄弱点 -> N/A

    # 超预算计划如实计入 over_budget，不自动修补。
    plan_over = {
        'reason': 'over',
        'days': [{'day': 1, 'tasks': [{'id': 't3', 'concept': 'K30', 'minutes': 70, 'criterion': 'c'}]}],
        'deferred': [],
    }
    rec_over = score_planning_record(
        profile_no_weak, plan_over, status='ready',
        published_edges=[('K06', 'K30'), ('K29', 'K30')], elapsed_ms=200, token_usage=None,
    )
    assert rec_over['over_budget'] is True and rec_over['valid_budget_compliant'] is False
    assert rec_over['prereq_satisfaction_rate'] == 0.5  # K06 通过、K29 未安排

    agg = aggregate_planning_group([rec_ok, rec_over], fixed_denominator=10)
    assert agg['executed_count'] == 2 and agg['not_run_count'] == 8
    assert agg['weak_na_n'] == 2 and agg['weak_coverage_rate'] is None
    assert agg['total_tokens'] is None  # 含未知用量时不伪造总 Token

    # 30 题知识问答固定分母，缺测返回 NOT_RUN；超时/漏答计失败。
    assert score_knowledge_batch([{'status': 'NOT_RUN'}] * 30)['status'] == 'NOT_RUN_PENDING_GOLD_REVIEW_AND_PAID_AUTH'
    qa_partial = [{'status': 'ok', 'hit_at_5': True, 'answer_correct': True, 'citation_valid': True}] * 3 + [{'status': 'timeout'}]
    qa_res = score_knowledge_batch(qa_partial, fixed_denominator=30)
    assert qa_res['hit_at_5_rate'] == 0.1 and qa_res['timeout_or_missing_count'] == 27


def test_paid_batch_cost_estimate_covers_60_planning_and_30_qa():
    cfg = json.loads((PROJECT_ROOT / 'eval/ablation_config.v1.json').read_text(encoding='utf-8'))
    est = estimate_paid_batch_cost(cfg, profiles_count=10)
    assert est['planning_60']['tasks'] == 60
    assert est['knowledge_qa_30']['questions'] == 30
    assert est['combined_conservative_peak_usd'] > 0
    assert est['recommended_budget_cap_usd'] >= est['combined_conservative_peak_usd']
