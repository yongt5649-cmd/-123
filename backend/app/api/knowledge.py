from fastapi import APIRouter, Request

from app.core.errors import AppError
from app.db.database import Database
from app.knowledge_graph.service import GraphService
from app.rag.index import load_index
from app.schemas.knowledge import ChunkResponse, GraphResponse

router = APIRouter()


@router.get('/graph', response_model=GraphResponse, tags=['knowledge'])
def graph(request: Request):
    settings = request.app.state.settings
    manifest = load_index(settings.vector_store_path, required=False)
    return GraphService(Database(settings.database_path)).get({d.id for d in manifest.documents} if manifest else set())


@router.get('/chunks/{id}', response_model=ChunkResponse, tags=['knowledge'])
def chunk(id: str, request: Request):
    with Database(request.app.state.settings.database_path).transaction() as db:
        row = db.execute('SELECT title,version,locator,body FROM chunk WHERE id=?', (id,)).fetchone()
        if row is None:
            raise AppError(404, 'CHUNK_NOT_FOUND', '原文片段不存在，请检查引用编号。')
        return ChunkResponse.model_validate(dict(row))
