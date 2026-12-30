"""初始化项目数据库；重复执行只校验，不覆盖现有数据。"""
import argparse
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from app.core.settings import Settings
from app.db.database import Database

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', type=Path)
    args = parser.parse_args()
    target = (ROOT / args.database).resolve() if args.database else Settings().database_path
    if not target.is_relative_to(ROOT):
        raise SystemExit('初始化脚本仅允许写当前项目目录。')
    print(json.dumps(Database(target).initialize(), ensure_ascii=False, indent=2))
