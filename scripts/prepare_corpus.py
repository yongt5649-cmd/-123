"""只生成可审阅分块，不将pending来源发布进正式库。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from pydantic import TypeAdapter
from app.rag.chunking import CHUNKER, chunk_markdown
from app.rag.files import atomic_json
from app.rag.sources import source_text
from app.schemas.knowledge import SourceManifest

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    output = (ROOT / args.output).resolve()
    if not output.is_relative_to(ROOT):
        raise SystemExit('输出必须位于项目目录。')
    sources = TypeAdapter(list[SourceManifest]).validate_json(args.manifest.read_bytes())
    documents = [d.model_dump() for s in sources for d in chunk_markdown(s, source_text(s, ROOT, require_review=False))]
    atomic_json(output, {'schema_version': 1, 'production_enabled': False, 'chunker': CHUNKER, 'documents': documents})
    print(json.dumps({'sources': len(sources), 'chunks': len(documents), 'production_enabled': False}))
