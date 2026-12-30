"""导出实际编译图拓扑；不运行角色、不调用模型。"""
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
from app.agents.workflow import Ports, build_workflow

def not_executed(state):
    raise RuntimeError('topology export must not invoke nodes')

if __name__=='__main__':
    print(build_workflow(Ports(*[not_executed]*4)).get_graph().draw_mermaid())
