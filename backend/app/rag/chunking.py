"""400字目标/约60字完整段重叠；公式与代码视为不可拆单元。"""
import re

from app.core.errors import AppError
from app.rag.files import canonical, digest
from app.schemas.knowledge import ChunkDocument, SourceManifest

CHUNKER = {'name': 'markdown-block-v1', 'target_chars': 400, 'overlap_chars': 60}


def markdown_units(text: str):
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        if not lines[i].strip():
            i += 1
            continue
        start = i
        value = lines[i].strip()
        fence = re.match(r'^(`{3,}|~{3,})', value)
        if fence:
            marker = fence[1]
            i += 1
            while i < len(lines) and not re.match(r'^' + re.escape(marker[0]) + '{' + str(len(marker)) + r',}\s*$', lines[i].strip()):
                i += 1
            if i == len(lines):
                raise AppError(422, 'UNCLOSED_BLOCK', '代码围栏未闭合，拒绝截断导入。')
            i += 1
        elif value.startswith('$$'):
            i += 1
            if value.count('$$') < 2:
                while i < len(lines) and '$$' not in lines[i]:
                    i += 1
                if i == len(lines):
                    raise AppError(422, 'UNCLOSED_BLOCK', '公式块未闭合，拒绝截断导入。')
                i += 1
        elif value.startswith(r'\['):
            i += 1
            if r'\]' not in value:
                while i < len(lines) and r'\]' not in lines[i]:
                    i += 1
                if i == len(lines):
                    raise AppError(422, 'UNCLOSED_BLOCK', '公式块未闭合，拒绝截断导入。')
                i += 1
        elif re.match(r'^#{1,6}\s', value):
            i += 1
        else:
            i += 1
            while i < len(lines) and lines[i].strip() and not re.match(r'^\s*(#{1,6}\s|`{3,}|~{3,}|\$\$|\\\[)', lines[i]):
                i += 1
        yield start + 1, i, '\n'.join(lines[start:i])


def chunk_markdown(source: SourceManifest, text: str) -> list[ChunkDocument]:
    chunks = []
    buffer = []
    heading = source.title
    buffer_heading = heading

    def emit():
        if not buffer:
            return
        body = '\n\n'.join(unit[2] for unit in buffer)
        locator = f'{buffer_heading} / L{buffer[0][0]}-L{buffer[-1][1]}'
        key = digest(canonical([source.id, source.version, source.title, locator, body,
                                source.license_note, sorted(set(source.concepts))]))
        chunks.append(ChunkDocument(id='chunk_' + key, source_id=source.id, title=source.title,
            version=source.version, locator=locator, body=body, license_note=source.license_note,
            concepts=sorted(set(source.concepts))))

    for unit in markdown_units(text):
        if re.match(r'^#{1,6}\s', unit[2]):
            emit()
            buffer = []
            heading = unit[2].lstrip('#').strip()
        elif buffer and sum(len(u[2]) + 2 for u in buffer) + len(unit[2]) > CHUNKER['target_chars']:
            emit()
            # 仅重叠完整的小段，绝不按字节截断公式/代码；目标并非硬上限。
            tail, size = [], 0
            for old in reversed(buffer):
                if size + len(old[2]) > CHUNKER['overlap_chars']:
                    break
                tail.insert(0, old)
                size += len(old[2])
            buffer = tail
        if not buffer:
            buffer_heading = heading
        buffer.append(unit)
    emit()
    if not chunks:
        raise AppError(422, 'SOURCE_EMPTY', '资料没有可索引的内容。')
    return chunks
