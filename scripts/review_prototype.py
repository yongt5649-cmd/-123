"""使用隔离安装的 PyMuPDF 读取 PDF 全文、内部跳转并渲染每一页。"""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.tools/pdf_review'))
import pymupdf

out = ROOT / 'docs/04_development/evidence/prototype'
out.mkdir(parents=True, exist_ok=True)
document = pymupdf.open(next((ROOT / '文档').glob('*.pdf')))
texts, pages = [], []
for i, page in enumerate(document):
    texts.append(f'## Page {i + 1}\n{page.get_text()}')
    links = []
    for link in page.get_links():
        links.append({k: list(v) if isinstance(v, (pymupdf.Rect, pymupdf.Point)) else v for k, v in link.items()})
    pages.append({'page': i + 1, 'width': page.rect.width, 'height': page.rect.height, 'links': links})
    page.get_pixmap(matrix=pymupdf.Matrix(1, 1)).save(out / f'page-{i + 1:02d}.png')
(out / 'text.txt').write_text('\n'.join(texts), encoding='utf-8')
(out / 'links.json').write_text(json.dumps(pages, ensure_ascii=False, indent=2), encoding='utf-8')
print('Pages:', len(document), 'Links:', sum(len(p['links']) for p in pages))
print('\n'.join(texts))
