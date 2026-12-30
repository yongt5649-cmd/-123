"""外部协议沿用原契约，内部JSON带schema_version。"""
from typing import Annotated, Literal
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Identifier = Annotated[str, Field(min_length=1, max_length=128)]
PositiveInt = Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class ProfileInput(StrictModel):
    goal: Identifier
    days: PositiveInt
    minutes: PositiveInt


class Revision(StrictModel):
    rev: PositiveInt


class Statistic(StrictModel):
    concept: str
    answered: int
    hits: int
    last_cause: str
    last_seen: str


class HomeResponse(StrictModel):
    profile: ProfileInput | None
    active_id: str
    completed: list[str]
    stats: list[Statistic]


class PaperInput(StrictModel):
    kind: Literal['initial', 'confirm', 'practice', 'retest']
    concept: Identifier


class QuestionPayload(StrictModel):
    schema_version: Literal[1] = 1
    prompt: Annotated[str, Field(min_length=1, max_length=10000)]
    options: Annotated[dict[str, str], Field(min_length=2, max_length=16)]
    answer: Annotated[str, Field(min_length=1, max_length=16)]
    causes: dict[str, str] = Field(default_factory=dict)
    explanation: Annotated[str, Field(min_length=1, max_length=10000)]

    @model_validator(mode='after')
    def valid_options(self):
        if self.answer not in self.options or any(not k or len(k) > 16 or not v for k, v in self.options.items()):
            raise ValueError('选项与标准答案不一致')
        if set(self.causes) - set(self.options) or self.answer in self.causes:
            raise ValueError('错因只能关联错误选项')
        return self


class Review(StrictModel):
    reviewer: Annotated[str, Field(min_length=1)]
    reviewed_at: Annotated[str, Field(min_length=1)]
    source: Annotated[str, Field(min_length=1)]
    note: Annotated[str, Field(min_length=1)]

    @model_validator(mode='after')
    def timestamp_has_timezone(self):
        if datetime.fromisoformat(self.reviewed_at).tzinfo is None:
            raise ValueError('审核时间需包含时区')
        return self


class QuestionRecord(StrictModel):
    id: Identifier
    main: Identifier
    verified: bool = False
    payload: QuestionPayload
    review: Review | None = None

    @model_validator(mode='after')
    def reviewed_when_verified(self):
        if self.verified and self.review is None:
            raise ValueError('核验题必须提供人工审核记录')
        return self


class StoredQuestion(QuestionPayload):
    review: Review | None = None


class PublicQuestion(StrictModel):
    id: str
    prompt: str
    options: list[str]
    verified: bool


class PaperResponse(StrictModel):
    id: str
    items: list[PublicQuestion]


class AnswerInput(StrictModel):
    qid: Identifier
    choice: Annotated[str, Field(min_length=1, max_length=16)] | None


class AnswerResponse(StrictModel):
    correct: bool | None
    counted: bool
    key: str
    explanation: str
    concept: str
    next: str


class QuestionSnapshot(StrictModel):
    id: str
    main: str
    verified: bool
    payload: StoredQuestion


class SavedAnswer(StrictModel):
    choice: str | None
    result: AnswerResponse


class PaperDocument(StrictModel):
    schema_version: Literal[1] = 1
    concept: str
    items: list[QuestionSnapshot]
    responses: dict[str, SavedAnswer] = Field(default_factory=dict)


class Task(StrictModel):
    id: Identifier
    concept: Identifier
    minutes: PositiveInt
    criterion: Annotated[str, Field(min_length=1, max_length=10000)]


class PlanDay(StrictModel):
    day: PositiveInt
    tasks: list[Task]


class PlanBody(StrictModel):
    schema_version: Literal[1] = 1
    reason: Annotated[str, Field(min_length=1, max_length=10000)]
    days: Annotated[list[PlanDay], Field(min_length=1)]
    deferred: list[Task] = Field(default_factory=list)

    @model_validator(mode='after')
    def unique_ids_and_days(self):
        days = [day.day for day in self.days]
        ids = [task.id for day in self.days for task in day.tasks] + [task.id for task in self.deferred]
        if len(days) != len(set(days)) or days != sorted(days) or len(ids) != len(set(ids)):
            raise ValueError('计划日或任务ID重复/顺序无效')
        return self


class PublicPlan(StrictModel):
    id: str
    status: Literal['candidate', 'active', 'retired', 'declined']
    reason: str
    days: list[PlanDay]
    deferred: list[Task]


class PlanComparison(StrictModel):
    current: PublicPlan | None
    proposal: PublicPlan


class DecisionInput(StrictModel):
    action: Literal['accept', 'decline']


class ActivePlan(StrictModel):
    active_id: str


class CompletionInput(StrictModel):
    done: Literal[True]

    @field_validator('done', mode='before')
    @classmethod
    def boolean_true_only(cls, value):
        if value is not True:
            raise ValueError('完成操作只接受JSON布尔true')
        return value


class CompletionResponse(StrictModel):
    done: bool


class RunContext(StrictModel):
    schema_version: Literal[1] = 1
    kind: Literal['plan', 'adjust', 'lesson', 'resume', 'basic']
    goal: str
    days: PositiveInt
    minutes: PositiveInt
    schedule_date: str
    trigger_id: str = ''
    index_version: str = ''
    concept: str = ''
    parent_plan_id: str | None = None
    feedback_action: Literal['continue', 'needs_input', 'confirm', 'adjust', 'resume', 'basic', 'keep_path'] = 'continue'
    evidence_ids: list[str] = Field(default_factory=list)
    deadline: str = ''
    result_id: str = ''
    lesson_id: str = ''
    error_code: str = ''

    @model_validator(mode='after')
    def valid_date(self):
        date.fromisoformat(self.schedule_date)
        if self.deadline:
            if datetime.fromisoformat(self.deadline).tzinfo is None:
                raise ValueError('截止时间需包含时区')
        return self


class RunInput(StrictModel):
    kind: Literal['plan', 'adjust', 'lesson', 'resume', 'basic']
    concept: Identifier
    trigger_id: Annotated[str, Field(max_length=128)]


class RunCreated(StrictModel):
    run_id: str


class PublicEvent(StrictModel):
    seq: PositiveInt
    agent: str
    status: str
    reason: str
    refs: list[str]
    ms: Annotated[int, Field(strict=True, ge=0)]
    revision: Annotated[int, Field(strict=True, ge=0, le=1)]


class RunStatusResponse(StrictModel):
    state: Literal['queued', 'running', 'ready', 'needs_input', 'failed', 'timeout', 'interrupted']
    events: list[PublicEvent]
    result_id: str


class StoredEventDetail(StrictModel):
    schema_version: Literal[1] = 1
    reason: str = ''
    refs: list[str] = Field(default_factory=list)
    revision_count: Annotated[int, Field(strict=True, ge=0, le=1)] = 0
    input_summary: str = ''
    output_summary: str = ''
    evidence_ids: list[str] = Field(default_factory=list)
    token_usage: dict | None = None
    error_code: str = ''
    error_message: str = ''


class LessonSection(StrictModel):
    text: Annotated[str, Field(min_length=1, max_length=20000)]
    refs: Annotated[list[Identifier], Field(min_length=1)]


class StoredLessonBody(StrictModel):
    schema_version: Literal[1] = 1
    title: Annotated[str, Field(min_length=1, max_length=1000)]
    sections: Annotated[list[LessonSection], Field(min_length=1)]
    practice: list[str] = Field(default_factory=list)


class LessonResponse(StrictModel):
    concept: str
    sections: list[LessonSection]
    practice: list[str]
