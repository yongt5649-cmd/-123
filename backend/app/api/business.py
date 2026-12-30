from typing import Annotated

from fastapi import APIRouter, Header, Request

from app.db.database import Database
from app.schemas.business import (ActivePlan, AnswerInput, AnswerResponse, CompletionInput, CompletionResponse,
                                  DecisionInput, HomeResponse, PaperInput, PaperResponse, PlanComparison,
                                  ProfileInput, Revision)
from app.services.papers import PaperService
from app.services.plans import PlanService
from app.services.profile import ProfileService

router = APIRouter()
RequestKey = Annotated[str, Header(alias='Idempotency-Key', min_length=1, max_length=128, pattern=r'^[\x21-\x7e]+$')]


def database(request: Request) -> Database:
    return Database(request.app.state.settings.database_path)


@router.put('/profile', response_model=Revision, tags=['profile'])
def save_profile(value: ProfileInput, request: Request):
    return ProfileService(database(request)).save(value)


@router.get('/home', response_model=HomeResponse, tags=['profile'])
def home(request: Request):
    return ProfileService(database(request)).home()


@router.post('/papers', response_model=PaperResponse, tags=['assessment'])
def create_paper(value: PaperInput, request: Request, key: RequestKey):
    return PaperService(database(request)).create(value, key)


@router.post('/papers/{id}/answers', response_model=AnswerResponse, tags=['assessment'])
def answer(id: str, value: AnswerInput, request: Request, key: RequestKey):
    return PaperService(database(request)).answer(id, value, key)


@router.get('/plans/{id}', response_model=PlanComparison, tags=['plans'])
def get_plan(id: str, request: Request):
    return PlanService(database(request), request.app.state.settings.learning_timezone).get(id)


@router.post('/plans/{id}/decision', response_model=ActivePlan, tags=['plans'])
def decide_plan(id: str, value: DecisionInput, request: Request, key: RequestKey):
    return PlanService(database(request), request.app.state.settings.learning_timezone).decide(id, value, key)


@router.put('/tasks/{id}/completion', response_model=CompletionResponse, tags=['plans'])
def complete_task(id: str, value: CompletionInput, request: Request):
    return PlanService(database(request), request.app.state.settings.learning_timezone).complete(id)
