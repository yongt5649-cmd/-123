"""真实LangGraph执行，角色返回均为隔离夹具；不代表真实LLM结果。"""
import pytest
from app.agents.workflow import Snapshot, Ports, invoke_workflow
from app.schemas.business import RunContext


def snapshot(kind='plan', **updates):
    value=dict(run_id='ISOLATED_TEST_ONLY',base_rev=1,context=RunContext(kind=kind,goal='K30',days=1,minutes=60,
        schedule_date='2026-12-26',trigger_id='test_paper' if kind!='plan' else '',index_version='test-index'))
    return Snapshot(**dict(value,**updates))


def ports(reviews=None, failure='', diagnosis='proceed'):
    queue=list(reviews or ['accept'])
    def diagnose(state):
        if failure=='diagnosis': raise RuntimeError('PRIVATE_TEST_ERROR')
        return dict(action=diagnosis,summary='隔离测试',evidence_ids=state['snapshot']['evidence_ids'])
    def plan(state):
        if failure=='planner': raise RuntimeError('PRIVATE_TEST_ERROR')
        return {'reason':'isolated','days':[{'day':1,'tasks':[{'id':'test','concept':'K30','minutes':20,'criterion':'test'}]}],'deferred':[]}
    def tutor(state):
        if failure=='tutor': raise RuntimeError('PRIVATE_TEST_ERROR')
        return dict(title='isolated',claims=[dict(text='fixture',refs=['ISOLATED_CHUNK'])])
    def review(state):
        if failure=='reviewer': raise RuntimeError('PRIVATE_TEST_ERROR')
        return dict(decision=queue.pop(0),issues=[])
    return Ports(diagnose,plan,tutor,review)


def roles(result): return [e['agent'] for e in result['events']]


def test_five_real_nodes_and_immutable_input_copy():
    source=snapshot()
    result=invoke_workflow(ports(),source)
    assert result['status']=='draft_ready'
    assert roles(result)==['scheduler','diagnosis','planner','tutor','reviewer']
    assert source.context.minutes==60 and result['snapshot']==source
    assert [e['seq'] for e in result['events']]==list(range(1,6))
    assert all(e['ms']>=0 for e in result['events'])


def test_free_lesson_skips_diagnosis_and_planning():
    result=invoke_workflow(ports(),snapshot('lesson'))
    assert roles(result)==['scheduler','tutor','reviewer']
    assert 'plan' not in result


@pytest.mark.parametrize('kind',['adjust','resume','basic'])
def test_adjustment_without_evidence_stops_before_models(kind):
    result=invoke_workflow(ports(),snapshot(kind))
    assert result['status']=='needs_input' and roles(result)==['scheduler']


@pytest.mark.parametrize('kind',['adjust','resume','basic'])
def test_verified_feedback_route(kind):
    result=invoke_workflow(ports(),snapshot(kind,evidence_ids=['qid'],feedback_action=kind))
    assert result['status']=='draft_ready'


def test_needs_input_diagnosis_ends_run():
    result=invoke_workflow(ports(diagnosis='needs_input'),snapshot())
    assert result['status']=='needs_input' and roles(result)==['scheduler','diagnosis']


@pytest.mark.parametrize('failure',['diagnosis','planner','tutor','reviewer'])
def test_failure_events_match_actual_execution_and_do_not_leak(failure):
    result=invoke_workflow(ports(failure=failure),snapshot())
    assert result['status']=='failed' and roles(result)[-1]==failure
    assert result['events'][-1]['status']=='failed'
    assert 'PRIVATE_TEST_ERROR' not in str(result)


@pytest.mark.parametrize('first,second',[('revise_plan','revise_content'),('revise_content','revise_plan')])
def test_two_rework_edges_share_one_counter(first,second):
    result=invoke_workflow(ports([first,second]),snapshot())
    assert result['status']=='revision_exhausted' and result['revision']==1
    assert roles(result).count('reviewer')==2
    assert roles(result).count('planner')==(2 if first=='revise_plan' else 1)


def test_revision_can_complete_but_remains_draft():
    result=invoke_workflow(ports(['revise_plan','accept']),snapshot())
    assert result['status']=='draft_ready' and result['revision']==1
    assert roles(result).count('tutor')==2


def test_lesson_cannot_route_to_planner():
    result=invoke_workflow(ports(['revise_plan']),snapshot('lesson'))
    assert result['status']=='invalid_review_route' and 'planner' not in roles(result)


def test_diagnosis_cannot_invent_question_evidence():
    original=ports()
    bad=Ports(lambda s:dict(action='proceed',summary='bad',evidence_ids=['invented']),original.planner,original.tutor,original.reviewer)
    result=invoke_workflow(bad,snapshot())
    assert result['status']=='failed' and result['events'][-1]['code']=='DIAGNOSIS_EVIDENCE_INVALID'


def test_callback_input_mutation_does_not_change_snapshot():
    original=ports()
    def mutate(state):
        state['snapshot']['context']['minutes']=999
        return original.diagnosis(state)
    result=invoke_workflow(Ports(mutate,original.planner,original.tutor,original.reviewer),snapshot())
    assert result['snapshot'].context.minutes==60


def test_production_port_has_no_default_paid_permission():
    from app.agents.role_ports import deepseek_ports
    from app.agents.deepseek import DeepSeekClient
    from app.core.settings import Settings
    configured,usage=deepseek_ports(DeepSeekClient(Settings(_env_file=None)),allow_paid=False,evidence_loader=lambda s:[])
    result=invoke_workflow(configured,snapshot())
    assert result['status']=='failed' and result['events'][-1]['code']=='PAID_CALL_NOT_AUTHORIZED'
    assert usage[0]['usage'] is None


def test_missing_source_terminates_as_needs_input():
    from app.core.errors import AppError
    original=ports()
    def no_source(state):
        raise AppError(422,'RETRIEVAL_EMPTY','test')
    result=invoke_workflow(Ports(original.diagnosis,original.planner,no_source,original.reviewer),snapshot('lesson'))
    assert result['status']=='needs_input' and roles(result)==['scheduler','tutor']


def test_real_json_ports_with_mock_transport_run_four_model_roles():
    import httpx
    import json
    from pydantic import SecretStr
    from app.core.settings import Settings
    from app.agents.deepseek import DeepSeekClient
    from app.agents.role_ports import deepseek_ports
    original=ports()
    outputs=[original.diagnosis({'snapshot':{'evidence_ids':[]}}),original.planner({}),original.tutor({}),original.reviewer({})]
    calls=[]
    def respond(request):
        calls.append(json.loads(request.content))
        return httpx.Response(200,json={'choices':[{'finish_reason':'stop','message':{'content':json.dumps(outputs.pop(0))}}],
             'usage':{'prompt_tokens':10,'completion_tokens':10,'total_tokens':20}})
    settings=Settings(_env_file=None,deepseek_api_key=SecretStr('ISOLATED_TEST_ONLY'),deepseek_model='deepseek-flash')
    configured,usage=deepseek_ports(DeepSeekClient(settings,transport=httpx.MockTransport(respond)),
        allow_paid=True,evidence_loader=lambda s:[{'id':'ISOLATED_CHUNK','body':'test only'}])
    result=invoke_workflow(configured,snapshot())
    assert result['status']=='draft_ready' and len(calls)==4 and len(usage)==4
    assert [u['agent'] for u in usage]==['diagnosis','planner','tutor','reviewer']
