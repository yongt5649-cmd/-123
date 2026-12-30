"""只读本地固定revision；不自动下载，不执行远程模型代码。"""
import json
from pathlib import Path
from typing import Protocol

from app.core.errors import AppError
from app.rag.files import canonical, digest


class Embedder(Protocol):
    identity: dict

    def documents(self, texts: list[str]) -> list[list[float]]: ...
    def query(self, text: str) -> list[float]: ...


class LocalBGE:
    def __init__(self, model_dir: Path):
        self.model_dir = model_dir
        try:
            manifest = json.loads((model_dir / 'model_manifest.json').read_text(encoding='utf-8'))
            if (manifest['model'] != 'BAAI/bge-small-zh-v1.5' or manifest['dimension'] != 512
                    or manifest['device'] != 'cpu' or manifest['pooling'] != 'CLS' or not manifest['normalized']):
                raise ValueError('Incompatible model')
            for item in manifest['files']:
                path = (model_dir / item['name']).resolve()
                if not path.is_relative_to(model_dir.resolve()) or digest(path.read_bytes()) != item['sha256']:
                    raise ValueError('Model hash mismatch')
        except (OSError, KeyError, ValueError):
            raise AppError(503, 'EMBEDDING_NOT_READY', '本地模型缺失或哈希不符，请按固定版本准备模型。') from None
        self.identity = {'model': manifest['model'], 'revision': manifest['revision'], 'dimension': 512,
                         'pooling': 'CLS', 'normalized': True, 'max_tokens': 512,
                         'query_instruction': manifest['query_instruction'], 'files_digest': digest(canonical(manifest['files']))}
        self._tokenizer = self._model = None

    def _load(self):
        if self._model is None:
            import torch
            from transformers import AutoModel, AutoTokenizer
            torch.set_num_threads(4)
            self._tokenizer = AutoTokenizer.from_pretrained(self.model_dir, local_files_only=True, trust_remote_code=False)
            self._model = AutoModel.from_pretrained(self.model_dir, local_files_only=True,
                                                   trust_remote_code=False, use_safetensors=True).cpu().eval()

    def documents(self, texts: list[str]) -> list[list[float]]:
        self._load()
        import torch
        result = []
        for start in range(0, len(texts), 8):
            encoded = self._tokenizer(texts[start:start + 8], padding=True, truncation=False, return_tensors='pt')
            if encoded['input_ids'].shape[1] > 512:
                raise AppError(422, 'EMBEDDING_INPUT_TOO_LONG', '完整片段超出512 token；请人工调整分段，不截断公式或代码。')
            with torch.inference_mode():
                output = self._model(**encoded).last_hidden_state[:, 0]
                output = torch.nn.functional.normalize(output, p=2, dim=1)
            result.extend(output.cpu().tolist())
        return result

    def query(self, text: str) -> list[float]:
        return self.documents([self.identity['query_instruction'] + text])[0]
