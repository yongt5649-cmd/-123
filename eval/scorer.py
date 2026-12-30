"""SRS 第七节固定分母评分器与批量费用估算器（确定性实现，不改写原始输出）。"""
from __future__ import annotations

from statistics import median
from typing import Any

from pydantic import ValidationError

from app.schemas.business import PlanBody


def score_planning_record(
    profile: dict[str, Any],
    raw_plan: dict[str, Any] | None,
    *,
    status: str,
    published_edges: list[tuple[str, str]],
    elapsed_ms: int,
    token_usage: dict[str, int] | None,
) -> dict[str, Any]:
    """按 SRS 指标口径逐次评估单条规划输出；不做统一后处理修正。"""
    completed_ids = {t['id'] for t in profile.get('completed_tasks', [])}
    completed_concepts = {t['concept'] for t in profile.get('completed_tasks', [])}
    used_today = sum(int(t['minutes']) for t in profile.get('completed_tasks', []) if t.get('same_day'))

    # 仅以最新有效核验正确作为当次前置检查通过依据（与 plan_validation.py 一致，不标永久掌握）。
    latest_by_concept: dict[str, bool] = {}
    for att in profile.get('attempts', []):
        if att.get('correct') is not None:
            latest_by_concept[att['main']] = bool(att['correct'])
    initially_satisfied = set(completed_concepts) | {c for c, ok in latest_by_concept.items() if ok}

    goal = profile['goal']
    required_prereqs = sorted({src for src, dst in published_edges if dst == goal})
    weak_targets = list(profile.get('expected_weak_concepts', []))

    valid_schema = False
    parsed: PlanBody | None = None
    schema_error = ''
    if status == 'ready' and raw_plan is not None:
        try:
            parsed = PlanBody.model_validate(raw_plan)
            valid_schema = True
        except ValidationError as exc:
            schema_error = f'PLAN_SCHEMA_INVALID ({len(exc.errors())})'

    failure = (status != 'ready') or (not valid_schema)
    over_budget = False
    prereq_satisfied = 0
    weak_covered = 0

    if parsed is not None:
        days_limit = int(profile['days'])
        daily_budget = int(profile['minutes'])
        for day in parsed.days:
            if day.day > days_limit:
                over_budget = True
            pending = sum(t.minutes for t in day.tasks if t.id not in completed_ids)
            available = max(0, daily_budget - (used_today if day.day == 1 else 0))
            if pending > available:
                over_budget = True

        ordered_tasks = [t for d in parsed.days for t in d.tasks]
        planned_concepts = {t.concept for t in ordered_tasks}
        # 先修满足率：对每个必要前置项，要么已通过/已完成，要么在目标任务之前（或计划内无目标冲突地先行）安排。
        goal_pos = next((i for i, t in enumerate(ordered_tasks) if t.concept == goal), len(ordered_tasks))
        before_goal = {t.concept for t in ordered_tasks[:goal_pos]}
        for pre in required_prereqs:
            if pre in initially_satisfied or pre in before_goal:
                prereq_satisfied += 1
        for weak in weak_targets:
            if weak in planned_concepts:
                weak_covered += 1

    prereq_total = len(required_prereqs)
    weak_total = len(weak_targets)
    prereq_rate = None if prereq_total == 0 else (0.0 if failure else round(prereq_satisfied / prereq_total, 4))
    weak_rate = None if weak_total == 0 else (0.0 if failure else round(weak_covered / weak_total, 4))

    return {
        'profile_id': profile['id'],
        'pair_id': profile['pair_id'],
        'status': status,
        'valid_schema': valid_schema,
        'schema_error': schema_error,
        'failure': failure,
        'over_budget': over_budget,
        'valid_budget_compliant': (not failure) and (not over_budget),
        'prereq_satisfied': prereq_satisfied if not failure else 0,
        'prereq_total': prereq_total,
        'prereq_satisfaction_rate': prereq_rate,  # None 表示 N/A
        'weak_covered': weak_covered if not failure else 0,
        'weak_total': weak_total,
        'weak_coverage_rate': weak_rate,  # None 表示 N/A
        'elapsed_ms': int(elapsed_ms),
        'token_usage': token_usage,
    }


def aggregate_planning_group(records: list[dict[str, Any]], *, fixed_denominator: int = 10) -> dict[str, Any]:
    """按固定分母聚合一组规划评测；保留 N/A 计数与缺测数量。"""
    executed = [r for r in records if r.get('status') != 'NOT_RUN']
    not_run = fixed_denominator - len(executed)
    if not executed:
        return {
            'fixed_denominator': fixed_denominator,
            'executed_count': 0,
            'not_run_count': fixed_denominator,
            'status': 'NOT_RUN',
            'prereq_satisfaction_rate': None,
            'weak_coverage_rate': None,
            'over_budget_count': None,
            'failure_count': None,
            'valid_budget_compliant_count': None,
            'median_elapsed_ms': None,
            'total_tokens': None,
        }

    prereq_vals = [r['prereq_satisfaction_rate'] for r in executed if r['prereq_satisfaction_rate'] is not None]
    weak_vals = [r['weak_coverage_rate'] for r in executed if r['weak_coverage_rate'] is not None]
    usages = [r['token_usage'] for r in executed]
    known_total_tokens = (
        sum(int(u['total_tokens']) for u in usages if isinstance(u, dict) and isinstance(u.get('total_tokens'), int))
        if all(isinstance(u, dict) and isinstance(u.get('total_tokens'), int) for u in usages)
        else None
    )
    return {
        'fixed_denominator': fixed_denominator,
        'executed_count': len(executed),
        'not_run_count': max(0, not_run),
        'status': 'COMPLETE' if len(executed) == fixed_denominator else 'PARTIAL_SMOKE',
        'prereq_valid_n': len(prereq_vals),
        'prereq_na_n': len(executed) - len(prereq_vals),
        'prereq_satisfaction_rate': round(sum(prereq_vals) / len(prereq_vals), 4) if prereq_vals else None,
        'weak_valid_n': len(weak_vals),
        'weak_na_n': len(executed) - len(weak_vals),
        'weak_coverage_rate': round(sum(weak_vals) / len(weak_vals), 4) if weak_vals else None,
        'over_budget_count': sum(1 for r in executed if r['over_budget']),
        'failure_count': sum(1 for r in executed if r['failure']),
        'valid_budget_compliant_count': sum(1 for r in executed if r['valid_budget_compliant']),
        'median_elapsed_ms': round(median([r['elapsed_ms'] for r in executed]), 1),
        'total_tokens': known_total_tokens,
    }


def score_knowledge_batch(records: list[dict[str, Any]], *, fixed_denominator: int = 30) -> dict[str, Any]:
    """按固定 30 题分母统计 Hit@5、答案正确率与引用有效率；超时与漏答均按失败计。"""
    executed = [r for r in records if r.get('status') != 'NOT_RUN']
    if not executed:
        return {
            'fixed_denominator': fixed_denominator,
            'executed_count': 0,
            'not_run_count': fixed_denominator,
            'status': 'NOT_RUN_PENDING_GOLD_REVIEW_AND_PAID_AUTH',
            'hit_at_5_rate': None,
            'answer_accuracy_rate': None,
            'citation_validity_rate': None,
            'timeout_or_missing_count': None,
        }
    hits = sum(1 for r in executed if r.get('hit_at_5') is True)
    correct = sum(1 for r in executed if r.get('answer_correct') is True)
    cited = sum(1 for r in executed if r.get('citation_valid') is True)
    missed = fixed_denominator - len(executed) + sum(1 for r in executed if r.get('status') in ('timeout', 'missing', 'failed'))
    return {
        'fixed_denominator': fixed_denominator,
        'executed_count': len(executed),
        'not_run_count': max(0, fixed_denominator - len(executed)),
        'status': 'COMPLETE' if len(executed) == fixed_denominator else 'PARTIAL',
        'hit_at_5_rate': round(hits / fixed_denominator, 4),
        'answer_accuracy_rate': round(correct / fixed_denominator, 4),
        'citation_validity_rate': round(cited / fixed_denominator, 4),
        'timeout_or_missing_count': missed,
    }


def estimate_paid_batch_cost(config: dict[str, Any], *, profiles_count: int = 10) -> dict[str, Any]:
    """按官方峰时单价保守估算 60 规划任务 + 30 知识问答上限费用（仅作授权预算参考）。"""
    pricing = config['model_baseline']
    in_price = float(pricing['peak_input_usd_per_1m'])
    out_price = float(pricing['peak_output_usd_per_1m'])

    group_rows = []
    plan_in_total = 0
    plan_out_total = 0
    plan_calls_total = 0
    for grp in config['groups']:
        calls = int(grp['est_calls_per_task']) * profiles_count
        in_tok = calls * int(grp['est_input_tokens_per_call'])
        out_tok = calls * int(grp['est_output_tokens_per_call'])
        usd = (in_tok / 1_000_000) * in_price + (out_tok / 1_000_000) * out_price
        plan_calls_total += calls
        plan_in_total += in_tok
        plan_out_total += out_tok
        group_rows.append({
            'group': grp['id'],
            'tasks': profiles_count,
            'est_calls': calls,
            'est_input_tokens': in_tok,
            'est_output_tokens': out_tok,
            'conservative_peak_usd': round(usd, 4),
        })

    qa = config['knowledge_qa_30']
    qa_calls = int(qa['total_questions']) * int(qa['est_calls_per_question'])
    qa_in = qa_calls * int(qa['est_input_tokens_per_call'])
    qa_out = qa_calls * int(qa['est_output_tokens_per_call'])
    qa_usd = (qa_in / 1_000_000) * in_price + (qa_out / 1_000_000) * out_price

    plan_usd = (plan_in_total / 1_000_000) * in_price + (plan_out_total / 1_000_000) * out_price
    return {
        'model': pricing['model'],
        'pricing_date': pricing['pricing_checked_date'],
        'peak_input_usd_per_1m': in_price,
        'peak_output_usd_per_1m': out_price,
        'planning_60': {
            'tasks': profiles_count * len(config['groups']),
            'est_calls': plan_calls_total,
            'est_input_tokens': plan_in_total,
            'est_output_tokens': plan_out_total,
            'conservative_peak_usd': round(plan_usd, 4),
            'by_group': group_rows,
        },
        'knowledge_qa_30': {
            'questions': int(qa['total_questions']),
            'est_calls': qa_calls,
            'est_input_tokens': qa_in,
            'est_output_tokens': qa_out,
            'conservative_peak_usd': round(qa_usd, 4),
            'prerequisite': '须先完成 eval/knowledge_holdout/v1.pending.json 人工逐题金标准核验',
        },
        'combined_conservative_peak_usd': round(plan_usd + qa_usd, 4),
        'recommended_budget_cap_usd': round((plan_usd + qa_usd) * 1.5, 2),
    }
