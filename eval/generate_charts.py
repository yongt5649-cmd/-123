"""完全基于真实落盘证据生成 SVG 统计图；未运行的真实批量组显式标为 NOT_RUN（缺测），严禁虚构数据。"""
from __future__ import annotations

from collections import Counter
import json
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'docs/04_development/evidence/step4_7'
CHARTS = EVIDENCE / 'charts'


def esc(text: str) -> str:
    return text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def chart_pytest_by_module(xml_path: Path, out_svg: Path) -> dict:
    tree = ET.parse(xml_path)
    root = tree.getroot()
    suite = root.find('testsuite') if root.tag == 'testsuites' else root
    assert suite is not None
    counts = Counter()
    passed = 0
    failed = 0
    for tc in suite.findall('testcase'):
        classname = tc.attrib.get('classname', 'unknown')
        mod = classname.split('.')[-1]
        counts[mod] += 1
        if tc.find('failure') is not None or tc.find('error') is not None:
            failed += 1
        else:
            passed += 1

    items = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    width, bar_h, gap, top, left, right = 880, 26, 12, 84, 240, 90
    height = top + len(items) * (bar_h + gap) + 56
    max_val = max(v for _, v in items)
    usable_w = width - left - right

    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#f6f7f4" rx="14"/>',
        '<rect x="16" y="16" width="848" height="' + str(height - 32) + '" fill="#ffffff" stroke="#e8ede8" rx="12"/>',
        '<text x="36" y="48" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="18" font-weight="700" fill="#172c3b">'
        f'DeepTutor 自动化测试实测分布（总计 {passed + failed} 项 · 通过 {passed} · 失败 {failed}）</text>',
        '<text x="36" y="68" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="12" fill="#71828d">'
        '数据来源：docs/04_development/evidence/step4_7/pytest_results.xml（含 SRS T01–T10 与封存哈希断言）</text>',
    ]
    for i, (mod, val) in enumerate(items):
        y = top + i * (bar_h + gap)
        bw = max(6, round(usable_w * val / max_val))
        fill = '#f3c82e' if mod in ('test_srs_t01_t10', 'test_runs', 'test_eval_harness') else '#2f5d7c'
        lines.append(
            f'<text x="{left - 12}" y="{y + 18}" text-anchor="end" font-family="Consolas, monospace" '
            f'font-size="12" fill="#193247">{esc(mod)}</text>'
        )
        lines.append(f'<rect x="{left}" y="{y}" width="{bw}" height="{bar_h}" rx="6" fill="{fill}"/>')
        lines.append(
            f'<text x="{left + bw + 8}" y="{y + 18}" font-family="Segoe UI, Microsoft YaHei, sans-serif" '
            f'font-size="12" font-weight="700" fill="#193247">{val} passed</text>'
        )
    lines.append(
        f'<text x="36" y="{height - 26}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#71828d">'
        '说明：金色条为本阶段新增（4.4-04 持久队列、SRS T01–T10 验收套件、eval 评分器校验）；均为隔离/离线验证，不含未授权付费模型实测。</text>'
    )
    lines.append('</svg>')
    out_svg.write_text('\n'.join(lines), encoding='utf-8')
    return {'total': passed + failed, 'passed': passed, 'failed': failed, 'by_module': dict(items)}


def chart_ablation_and_cost(summary_path: Path, out_svg: Path) -> None:
    summary = json.loads(summary_path.read_text(encoding='utf-8'))
    smoke = summary['isolated_harness_smoke_12']['by_group']
    cost_groups = summary['paid_batch_cost_estimate']['planning_60']['by_group']
    qa_est = summary['paid_batch_cost_estimate']['knowledge_qa_30']
    total_usd = summary['paid_batch_cost_estimate']['combined_conservative_peak_usd']

    width, height = 920, 460
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#f6f7f4" rx="14"/>',
        '<rect x="16" y="16" width="888" height="428" fill="#ffffff" stroke="#e8ede8" rx="12"/>',
        '<text x="36" y="48" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="18" font-weight="700" fill="#172c3b">'
        'A–F 六组消融进度、隔离小样本验证与真实付费批量保守费用估算</text>',
        '<text x="36" y="68" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="12" fill="#a34c3d">'
        '真实付费批量状态：60 项规划任务 0/60（缺测 NOT_RUN）· 30 项独立问答 0/30（缺测，待金标准人审与费用授权）</text>',
    ]

    # 左侧面板：隔离小样本 12 次（2 画像 × A–F）验证开关独立性
    lines.append('<rect x="36" y="88" width="415" height="310" fill="#fbfcfa" stroke="#e8ede8" rx="10"/>')
    lines.append('<text x="52" y="114" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="13" font-weight="700" fill="#193247">'
                 '隔离 Harness 烟测（2 画像 × A–F = 12 次，非真实 LLM）</text>')
    lines.append('<text x="52" y="132" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#71828d">'
                 '验证无统一后处理、失败与超预算原样记录（分母=2 烟测 / 10 正式）</text>')
    for idx, gid in enumerate(['A', 'B', 'C', 'D', 'E', 'F']):
        y = 152 + idx * 38
        g = smoke[gid]
        ok = g['valid_budget_compliant_count']
        over = g['over_budget_count']
        fail = g['failure_count']
        lines.append(f'<text x="52" y="{y + 18}" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="#172c3b">组 {gid}</text>')
        bar_x = 104
        # 2 槽显示合规 / 超预算 / 失败
        seg_w = 95
        for slot in range(2):
            sx = bar_x + slot * (seg_w + 8)
            if slot < ok:
                color, lbl = '#23765d', '合规'
            elif slot < ok + fail:
                color, lbl = '#a34c3d', '评审拦截'
            else:
                color, lbl = '#d8ae20', '超预算'
            lines.append(f'<rect x="{sx}" y="{y}" width="{seg_w}" height="24" rx="6" fill="{color}"/>')
            lines.append(f'<text x="{sx + seg_w // 2}" y="{y + 16}" text-anchor="middle" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#ffffff">{lbl}</text>')
        lines.append(
            f'<text x="315" y="{y + 17}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#5f707b">'
            f'正式 10 题：缺测</text>'
        )

    # 右侧面板：真实批量（60 规划 + 30 问答）deepseek-flash 峰时保守费用估算
    lines.append('<rect x="469" y="88" width="415" height="310" fill="#fffdf3" stroke="#f3e5ac" rx="10"/>')
    lines.append('<text x="485" y="114" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="13" font-weight="700" fill="#193247">'
                 '待授权真实批量费用上限（deepseek-flash 峰时价）</text>')
    lines.append('<text x="485" y="132" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#7c754b">'
                 f'输入 $0.30/1M · 输出 $1.20/1M · 60 规划 + 30 问答合计约 ${total_usd:.4f}</text>')
    cost_bars = [(f"规划组 {r['group']} (10题)", r['conservative_peak_usd'], r['est_calls']) for r in cost_groups]
    cost_bars.append(('独立问答 (30题)', qa_est['conservative_peak_usd'], qa_est['est_calls']))
    max_usd = max(v for _, v, _ in cost_bars)
    for idx, (label, usd, calls) in enumerate(cost_bars):
        y = 150 + idx * 33
        bw = max(8, round(155 * usd / max_usd))
        lines.append(f'<text x="485" y="{y + 16}" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#193247">{esc(label)}</text>')
        lines.append(f'<rect x="618" y="{y + 2}" width="{bw}" height="18" rx="4" fill="#e7bb29"/>')
        lines.append(f'<text x="{624 + bw}" y="{y + 15}" font-family="Consolas, monospace" font-size="11" fill="#4c4622">${usd:.4f} ({calls}次)</text>')

    lines.append(
        '<text x="36" y="424" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="11" fill="#71828d">'
        '数据来源：docs/04_development/evidence/step4_7/ablation_isolated_smoke/summary.json · 本轮 paid_calls=0 · 真实批量须另行授权。</text>'
    )
    lines.append('</svg>')
    out_svg.write_text('\n'.join(lines), encoding='utf-8')


def main() -> None:
    CHARTS.mkdir(parents=True, exist_ok=True)
    pytest_stats = chart_pytest_by_module(EVIDENCE / 'pytest_results.xml', CHARTS / 'chart_1_test_coverage.svg')
    chart_ablation_and_cost(EVIDENCE / 'ablation_isolated_smoke/summary.json', CHARTS / 'chart_2_ablation_matrix.svg')
    print(json.dumps({'charts_generated': 2, 'pytest_stats': pytest_stats}, ensure_ascii=False))


if __name__ == '__main__':
    main()
