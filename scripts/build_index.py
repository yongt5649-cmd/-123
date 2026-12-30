"""只对有真实审核记录的本地来源构建正式索引。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from pydantic import TypeAdapter
from app.core.settings import Settings
from app.db.database import Database
from app.rag.embedding import LocalBGE
from app.rag.index import IndexBuilder
from app.schemas.knowledge import SourceManifest

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--acknowledge-reviewed', action='store_true', help='确认清单中是真实人工许可/内容审核记录')
    args = parser.parse_args()
    if not args.acknowledge_reviewed:
        raise SystemExit('发布前需真实人工审核并显式 --acknowledge-reviewed，预览请用prepare_corpus.py。')
    settings = Settings()
    if not settings.database_path.is_relative_to(ROOT) or not settings.vector_store_path.is_relative_to(ROOT):
        raise SystemExit('构建脚本仅允许写项目目录。')
    sources = TypeAdapter(list[SourceManifest]).validate_json(args.manifest.read_bytes())
    result = IndexBuilder(Database(settings.database_path), settings.vector_store_path,
                          LocalBGE(settings.embedding_model_path)).build(sources, ROOT)
    print(json.dumps(result, ensure_ascii=False))
