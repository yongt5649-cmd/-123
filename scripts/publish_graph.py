"""显式发布已人工核验子集；不自动启用原57条候选边。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from pydantic import TypeAdapter
from app.core.settings import Settings
from app.db.database import Database
from app.knowledge_graph.service import GraphService
from app.schemas.knowledge import GraphRelease, SourceManifest

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('release', type=Path)
    parser.add_argument('--sources', type=Path, required=True)
    parser.add_argument('--acknowledge-reviewed', action='store_true')
    args = parser.parse_args()
    if not args.acknowledge_reviewed:
        raise SystemExit('必须逐边人工核验，并显式 --acknowledge-reviewed；候选CSV不能直接发布。')
    settings = Settings()
    if not settings.database_path.is_relative_to(ROOT):
        raise SystemExit('只允许写本项目数据库。')
    release = GraphRelease.model_validate_json(args.release.read_bytes())
    sources = TypeAdapter(list[SourceManifest]).validate_json(args.sources.read_bytes())
    result = GraphService(Database(settings.database_path)).publish(release, sources, ROOT, ROOT / 'data/graph/releases')
    print(json.dumps(result, ensure_ascii=False))
