"""只导入用户提供的题目JSON；不会自动将生成题标为人工核验。"""
import argparse
import json
from pathlib import Path
import sys

from pydantic import TypeAdapter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.core.settings import Settings
from app.db.database import Database
from app.repositories.questions import import_questions
from app.schemas.business import QuestionRecord

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('file', type=Path)
    parser.add_argument('--database', type=Path)
    parser.add_argument('--allow-verified', action='store_true', help='明确确认文件中的人工核验记录，非自动审核')
    args = parser.parse_args()
    target = (ROOT / args.database).resolve() if args.database else Settings().database_path
    if not target.is_relative_to(ROOT):
        raise SystemExit('导入脚本仅允许写当前项目目录。')
    records = TypeAdapter(list[QuestionRecord]).validate_json(args.file.read_text(encoding='utf-8-sig'))
    with Database(target).transaction(write=True) as db:
        result = import_questions(db, records, allow_verified=args.allow_verified)
    print(json.dumps(result, ensure_ascii=False, indent=2))
