"""来源/审核/索引的版本化旁文件；公开响应保持原契约。"""
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, model_validator

from app.schemas.business import Identifier, StrictModel

Nonempty = Annotated[str, Field(min_length=1)]
Digest = Annotated[str, Field(pattern=r'^[a-f0-9]{64}$')]


class HumanReview(StrictModel):
    reviewer: Nonempty
    reviewed_at: Nonempty
    note: Nonempty

    @model_validator(mode='after')
    def timezone_required(self):
        if datetime.fromisoformat(self.reviewed_at).tzinfo is None:
            raise ValueError('审核时间必须含时区')
        return self


class SourceManifest(StrictModel):
    schema_version: Literal[1] = 1
    id: Identifier
    title: Nonempty
    authors: Annotated[list[Nonempty], Field(min_length=1)]
    url: Nonempty
    version: Nonempty
    local_path: Nonempty
    sha256: Digest
    license_note: Nonempty
    license_url: Nonempty
    license_path: Nonempty
    license_sha256: Digest
    concepts: Annotated[list[Identifier], Field(min_length=1)]
    review: HumanReview | None = None


class ChunkDocument(StrictModel):
    id: Identifier
    source_id: Identifier
    title: str
    version: str
    locator: str
    body: Nonempty
    license_note: Nonempty
    concepts: list[Identifier]


class EdgeRecord(StrictModel):
    src: Identifier
    dst: Identifier
    kind: Literal['requires_before', 'related', 'applied_to']
    source_id: Identifier
    source_sha256: Digest
    locator: Nonempty
    rationale: Nonempty
    review: HumanReview | None = None


class GraphRelease(StrictModel):
    schema_version: Literal[1] = 1
    edges: list[EdgeRecord]


class GraphNode(StrictModel):
    id: str
    name: str
    chapter: int
    chunks: list[str]


class PublicEdge(StrictModel):
    src: str
    dst: str
    kind: str


class GraphResponse(StrictModel):
    nodes: list[GraphNode]
    edges: list[PublicEdge]


class ChunkResponse(StrictModel):
    title: str
    version: str
    locator: str
    body: str
