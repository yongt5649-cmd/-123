"""本地检索CLI：不调用生成模型，不把检索结果直接称为答案。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.core.settings import Settings
from app.db.database import Database
from app.rag.embedding import LocalBGE
from app.rag.retrieval import Retriever

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('query')
    parser.add_argument('--concept', action='append')
    parser.add_argument('--chapter', type=int, action='append')
    args = parser.parse_args()
    settings = Settings()
    result = Retriever(Database(settings.database_path), settings.vector_store_path,
        LocalBGE(settings.embedding_model_path)).search(args.query, concepts=args.concept, chapters=args.chapter)
    print(json.dumps({'index_version': result.index_version, 'scores': result.scores,
        'dense_ids': result.dense_ids, 'lexical_ids': result.lexical_ids,
        'documents': [d.model_dump() for d in result.documents]}, ensure_ascii=False, indent=2))
