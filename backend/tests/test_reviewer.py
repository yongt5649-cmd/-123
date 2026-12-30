"""真实LangGraph+SQLite，语义判断均为隔离夹具，不冒充LLM实测。"""
from datetime import datetime
from zoneinfo import ZoneInfo
import pytest
from app.agents.workflow import Ports, Snapshot, invoke_workflow
from app.agents.reviewer import reviewed_ports
from app.rag.retrieval import RetrievalContext
from app.schemas.business import RunContext
from app.schemas.knowledge import ChunkDocument


@pytest.fixture
def review_data(database,profile):
    document=ChunkDocument(id='fixture_chunk',source_id='fixture',title='test',version='v1',locator='L1',
        body='isolated chain rule',license_note='TEST_ONLY',concepts=['K30'])
    with database.transaction(write=True) as db:
        db.execute('INSERT INTO chunk VALUES(?,?,?,?,?,?,?)',(document.id,document.title,document.version,document.locator,document.body,document.license_note,'frozen'))
        db.execute('INSERT INTO tag VALUES(?,?)',(document.id,'K30'))
    context=RetrievalContext('frozen',(document,),((document.id,0.1),),(document.id,),())
    return context


def run_case(database,context,*,minutes=20,second_minutes=20,judgments=None,refs=None,kind='plan',index='frozen'):
    calls={'planner':0,'retrieve':0,'semantic':0,'evidence':[]}
    def plan(state):
        calls['planner']+=1
        amount=minutes if state.get('revision',0)==0 else second_minutes
        return {'reason':'fixture','days':[{'day':1,'tasks':[{'id':'new_task','concept':'K30','minutes':amount,'criterion':'test'}]}],'deferred':[]}
    def tutor(state):
        calls['evidence'].append(state['_retrieval_evidence'])
        return {'title':'test','claims':[{'text':'fixture claim','refs':refs or ['fixture_chunk']}]}
    def retrieve(snapshot):
        calls['retrieve']+=1
        return context
    outcomes=list(judgments or [(True,'appropriate')])
    def assess(payload):
        calls['semantic']+=1
        assert payload['claims'][0]['sources'][0]['body']=='isolated chain rule'
        assert '已掌握' not in str(payload)
        supported,difficulty=outcomes.pop(0)
        return {'claims':[{'claim_no':1,'supported':supported,'difficulty':difficulty,'reason':'ISOLATED_TEST_ONLY'}]}
    base=Ports(lambda s:{'action':'proceed','evidence_ids':[],'summary':'test'},plan,tutor,
               lambda s:pytest.fail('unguarded reviewer must not run'))
    with database.transaction() as db:
        profile=db.execute('SELECT * FROM profile').fetchone()
        rev=profile['rev']
    snapshot=Snapshot(run_id='fixture',base_rev=rev,context=RunContext(kind=kind,goal='K30',days=3,minutes=60,
        schedule_date=datetime.now(ZoneInfo('Asia/Hong_Kong')).date().isoformat(),index_version=index))
    result=invoke_workflow(reviewed_ports(base,database,retrieve,assess),snapshot)
    return result,calls


def test_70_to_60_reports_exact_excess_then_repairs(database,review_data):
    result,calls=run_case(database,review_data,minutes=70,second_minutes=60)
    assert result['status']=='draft_ready' and result['revision']==1
    assert calls['planner']==2 and calls['semantic']==1
    assert result['plan'].days[0].tasks[0].minutes==60


def test_budget_issue_contains_10_and_no_semantic_override(database,review_data):
    result,calls=run_case(database,review_data,minutes=70,second_minutes=70)
    assert result['status']=='revision_exhausted' and calls['semantic']==0
    assert '10分钟' in result['review'].issues[0]
    with database.transaction() as db:
        assert db.execute('SELECT count(*) FROM plan').fetchone()[0]==0


def test_published_prerequisite_cannot_be_overridden(database,review_data):
    with database.transaction(write=True) as db:
        db.execute("INSERT INTO edge VALUES('K06','K30','requires_before')")
    result,calls=run_case(database,review_data)
    assert result['status']=='revision_exhausted'
    assert result['review'].issues[0].startswith('PREREQUISITE_NOT_SATISFIED') and calls['semantic']==0


@pytest.mark.parametrize('supported,difficulty',[(False,'appropriate'),(True,'too_hard'),(True,'too_easy'),(True,'unknown')])
def test_semantic_or_difficulty_failure_requires_content_rework(database,review_data,supported,difficulty):
    result,calls=run_case(database,review_data,judgments=[(supported,difficulty),(True,'appropriate')])
    assert result['status']=='draft_ready' and result['revision']==1
    assert calls['planner']==1 and calls['retrieve']==2 and calls['semantic']==2


def test_budget_and_content_rework_share_counter(database,review_data):
    result,calls=run_case(database,review_data,minutes=70,second_minutes=60,judgments=[(False,'appropriate')])
    assert result['status']=='revision_exhausted' and result['revision']==1
    assert calls['semantic']==1


def test_reference_not_retrieved_never_reaches_semantic(database,review_data):
    result,calls=run_case(database,review_data,refs=['invented'])
    assert result['status']=='revision_exhausted' and calls['semantic']==0
    assert 'CITATION_NOT_RETRIEVED' in result['review'].issues[0]


def test_wrong_index_snapshot_stops_before_generation(database,review_data):
    result,calls=run_case(database,review_data,index='wrong')
    assert result['status']=='failed' and calls['semantic']==0
    assert result['events'][-1]['code']=='INDEX_SNAPSHOT_MISMATCH'


def test_direct_lesson_review_works_without_plan(database,review_data):
    result,calls=run_case(database,review_data,kind='lesson')
    assert result['status']=='draft_ready' and calls['planner']==0
    assert calls['retrieve']==1 and calls['semantic']==1


def test_failed_review_preserves_active_plan_and_completed_history(database,review_data):
    from conftest import candidate
    from test_plans import body
    from app.services.plans import PlanService
    from app.schemas.business import DecisionInput
    plan_id=candidate(database,body('old_task',20))
    PlanService(database).decide(plan_id,DecisionInput(action='accept'),'accept_test')
    PlanService(database).complete('old_task')
    result,_=run_case(database,review_data,minutes=70,second_minutes=70)
    assert result['status']=='revision_exhausted'
    with database.transaction() as db:
        assert db.execute("SELECT id FROM plan WHERE status='active'").fetchone()[0]==plan_id
        assert db.execute('SELECT task_id FROM progress').fetchone()[0]=='old_task'


def test_semantic_coverage_cannot_omit_or_duplicate_claims(database,review_data):
    from app.agents.reviewer import reviewed_ports
    original=Ports(lambda s:None,lambda s:None,
        lambda s:{'title':'test','claims':[{'text':'test','refs':['fixture_chunk']}]},lambda s:None)
    current=Snapshot(run_id='fixture',base_rev=1,context=RunContext(kind='lesson',goal='K30',days=3,minutes=60,
        schedule_date=datetime.now(ZoneInfo('Asia/Hong_Kong')).date().isoformat(),index_version='frozen'))
    guarded=reviewed_ports(original,database,lambda s:review_data,lambda p:{'claims':[]})
    result=invoke_workflow(guarded,current)
    assert result['status']=='reject' and result['review'].issues==['SEMANTIC_COVERAGE_INVALID']


def test_stale_profile_is_rejected_before_semantic(database,review_data):
    from app.agents.reviewer import reviewed_ports
    original=Ports(lambda s:None,lambda s:None,
        lambda s:{'title':'test','claims':[{'text':'test','refs':['fixture_chunk']}]},lambda s:None)
    current=Snapshot(run_id='fixture',base_rev=0,context=RunContext(kind='lesson',goal='K30',days=3,minutes=60,
        schedule_date=datetime.now(ZoneInfo('Asia/Hong_Kong')).date().isoformat(),index_version='frozen'))
    guarded=reviewed_ports(original,database,lambda s:review_data,lambda p:pytest.fail('stale snapshot must stop'))
    result=invoke_workflow(guarded,current)
    assert result['status']=='reject' and result['review'].issues==['STALE_SNAPSHOT']
