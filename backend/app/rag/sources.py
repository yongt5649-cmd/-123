"""源文件只读、哈希回查；审核声明不等于软件能代替人审核。"""
from pathlib import Path

from app.core.errors import AppError
from app.rag.files import digest, local_file
from app.schemas.knowledge import SourceManifest


def source_text(source: SourceManifest, root: Path, *, require_review: bool = True) -> str:
    if require_review and source.review is None:
        raise AppError(422, 'SOURCE_REVIEW_REQUIRED', '来源尚无人工审核记录，不能发布正式索引。')
    data = local_file(root, source.local_path).read_bytes()
    license_data = local_file(root, source.license_path).read_bytes()
    if digest(data) != source.sha256 or digest(license_data) != source.license_sha256:
        raise AppError(422, 'SOURCE_HASH_MISMATCH', '来源或许可文件哈希不一致，停止导入。')
    try:
        return data.decode('utf-8-sig').replace('\r\n', '\n').replace('\r', '\n')
    except UnicodeDecodeError:
        raise AppError(422, 'SOURCE_ENCODING_INVALID', '来源必须是UTF-8文本。') from None
