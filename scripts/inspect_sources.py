"""只读提取原始资料；附件解压前校验路径，禁止覆盖。Python 标准库即可运行。"""
from pathlib import Path
import hashlib
import json
import stat
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/04_development/evidence'
OUT.mkdir(parents=True, exist_ok=True)
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
manifest = []
for source in sorted((ROOT / '文档').rglob('*')):
    if not source.is_file():
        continue
    manifest.append({'path': str(source.relative_to(ROOT)), 'bytes': source.stat().st_size,
                     'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})
    if source.suffix == '.docx':
        with zipfile.ZipFile(source) as z:
            lines = []
            for name in z.namelist():
                if name == 'word/document.xml' or (name.startswith('word/') and
                    any(x in name for x in ['header', 'footer', 'footnotes', 'endnotes', 'comments']) and name.endswith('.xml')):
                    lines.append(f'## OOXML part: {name}')
                    tree = ET.fromstring(z.read(name))
                    for p in tree.findall('.//w:p', NS):
                        text = ''.join(e.text or '' for e in p.iter() if e.tag in
                                       [f'{{{NS["w"]}}}t', '{http://schemas.openxmlformats.org/officeDocument/2006/math}t'])
                        style = p.find('w:pPr/w:pStyle', NS)
                        prefix = f'[{style.get(chr(123)+NS["w"]+chr(125)+"val")}] ' if style is not None else ''
                        lines.append(prefix + text)
            (OUT / (source.stem + '.txt')).write_text('\n'.join(lines), encoding='utf-8')
    if source.suffix == '.zip':
        target = ROOT / 'docs/03_design/attachments_v1'
        with zipfile.ZipFile(source) as z:
            infos = z.infolist()
            if sum(i.file_size for i in infos) > 50_000_000:
                raise ValueError('附件超出预期大小')
            for info in infos:
                dest = (target / info.filename.replace('\\', '/')).resolve()
                if not dest.is_relative_to(target.resolve()) or ':' in info.filename or stat.S_ISLNK(info.external_attr >> 16):
                    raise ValueError('不安全的附件路径')
                if dest.exists():
                    raise FileExistsError(dest)
            for info in infos:
                dest = target / info.filename.replace('\\', '/')
                if info.is_dir():
                    dest.mkdir(parents=True, exist_ok=True)
                else:
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with dest.open('xb') as f:
                        f.write(z.read(info))
(OUT / 'source_manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(manifest, ensure_ascii=False, indent=2))
