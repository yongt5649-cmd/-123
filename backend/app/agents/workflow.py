"""五角色控制流；不自动发布、不自动建run，持久队列在4.4-04接入。"""
from copy import deepcopy
from dataclasses import dataclass
from time import monotonic
from typing import Callable, Literal, TypedDict

from pydantic import ConfigDict, Field
from langgraph.graph import StateGraph, START, END
from langsmith import tracing_context

from app.core.errors import AppError
from app.schemas.business import StrictModel, RunContext, PlanBody


class Snapshot(StrictModel):
    model_config = ConfigDict(strict=True, extra='forbid', frozen=True)
    run_id: str = Field(min_length=1)
    base_rev: int = Field(ge=0)
    context: RunContext
    # 仅受信服务层从已保存的答卷反馈装载；不能直接信任HTTP用户提供的证据。
    feedback_action: Literal['continue','needs_input','confirm','adjust','resume','basic','keep_path'] = 'continue'
    evidence_ids: list[str] = Field(default_factory=list)


class Diagnosis(StrictModel):
    action: Literal['proceed','needs_input']
    evidence_ids: list[str]
    summary: str


class Claim(StrictModel):
    text: str = Field(min_length=1)
    refs: list[str] = Field(min_length=1)


class LessonDraft(StrictModel):
    title: str = Field(min_length=1)
    claims: list[Claim] = Field(min_length=1)


class Review(StrictModel):
    decision: Literal['accept','revise_plan','revise_content','reject','needs_input']
    issues: list[str]


class State(TypedDict, total=False):
    snapshot: Snapshot
    diagnosis: Diagnosis
    plan: PlanBody
    lesson: LessonDraft
    review: Review
    revision: int
    status: str
    events: list[dict]


@dataclass(frozen=True)
class Ports:
    diagnosis: Callable[[dict], Diagnosis]
    planner: Callable[[dict], PlanBody]
    tutor: Callable[[dict], LessonDraft]
    reviewer: Callable[[dict], Review]


def build_workflow(ports: Ports):
    """所有端口都必须注入实际实现；没有固定答案或默认成功的占位节点。"""
    schemas = {'diagnosis': Diagnosis, 'planner': PlanBody, 'tutor': LessonDraft, 'reviewer': Review}
    destinations = {'diagnosis': 'diagnosis', 'planner': 'plan', 'tutor': 'lesson', 'reviewer': 'review'}

    def event(state, role, status, start, code=''):
        return state.get('events', []) + [{'seq':len(state.get('events', []))+1, 'agent':role,
            'status':status, 'ms':round((monotonic()-start)*1000), 'revision':state.get('revision',0), 'code':code}]

    def scheduler(state):
        start=monotonic()
        snapshot=state['snapshot']
        kind=snapshot.context.kind
        needs = kind in ('adjust','resume','basic') and (
            not snapshot.evidence_ids or snapshot.feedback_action != kind or not snapshot.context.trigger_id)
        return {'status':'needs_input' if needs else 'running',
                'events':event(state,'scheduler','needs_input' if needs else 'completed',start)}

    def node(role):
        def execute(state):
            start=monotonic()
            try:
                # 回调只能拿副本；返回值仅写入角色专属槽，无法覆盖run_id/预算/revision。
                inputs={k:(v.model_dump() if isinstance(v,StrictModel) else deepcopy(v))
                        for k,v in state.items() if k!='events'}
                output=getattr(ports,role)(deepcopy(inputs))
                output=schemas[role].model_validate(output.model_dump() if isinstance(output,StrictModel) else output, strict=True)
                if role=='diagnosis' and set(output.evidence_ids)-set(state['snapshot'].evidence_ids):
                    raise AppError(422,'DIAGNOSIS_EVIDENCE_INVALID','诊断引用未知答题证据。')
                update={destinations[role]:output, 'events':event(state,role,'completed',start)}
                if role=='diagnosis' and output.action=='needs_input': update['status']='needs_input'
                if role=='reviewer':
                    if output.decision=='accept': update['status']='draft_ready'
                    elif output.decision in ('reject','needs_input'): update['status']=output.decision
                    elif state.get('revision',0)>=1: update['status']='revision_exhausted'
                    elif output.decision=='revise_plan' and state['snapshot'].context.kind=='lesson': update['status']='invalid_review_route'
                    else: update.update(status='revising',revision=state.get('revision',0)+1)
                return update
            except Exception as error:
                # 不将模型正文/异常字符串或隐藏推理塞入事件。
                code=error.code if isinstance(error,AppError) else 'NODE_FAILED'
                status='needs_input' if code in ('RETRIEVAL_EMPTY','INDEX_NOT_READY') else 'failed'
                return {'status':status,'events':event(state,role,status,start,code)}
        return execute

    graph=StateGraph(State)
    graph.add_node('scheduler',scheduler)
    for role in schemas: graph.add_node(role,node(role))
    graph.add_edge(START,'scheduler')
    graph.add_conditional_edges('scheduler',lambda s: END if s['status']=='needs_input' else
        ('tutor' if s['snapshot'].context.kind=='lesson' else 'diagnosis'),[END,'tutor','diagnosis'])
    graph.add_conditional_edges('diagnosis',lambda s: 'planner' if s['status']=='running' else END,['planner',END])
    graph.add_conditional_edges('planner',lambda s: END if s['status'] in ('failed','needs_input') else 'tutor',[END,'tutor'])
    graph.add_conditional_edges('tutor',lambda s: END if s['status'] in ('failed','needs_input') else 'reviewer',[END,'reviewer'])
    graph.add_conditional_edges('reviewer',lambda s: END if s['status']!='revising' else
        ('planner' if s['review'].decision=='revise_plan' else 'tutor'),[END,'planner','tutor'])
    return graph.compile()


def invoke_workflow(ports: Ports, snapshot: Snapshot) -> State:
    # 不启用云追踪；不重试模型节点，不将完整共享状态发送到LangSmith。
    with tracing_context(enabled=False):
        return build_workflow(ports).invoke({'snapshot':snapshot.model_copy(deep=True), 'revision':0,
            'status':'pending','events':[]},config={'recursion_limit':20,'callbacks':[]})
