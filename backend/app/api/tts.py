"""微软 Edge-TTS 神经语音合成接口（默认云扬 zh-CN-YunyangNeural，本地 MP3 缓存实现秒播）。"""
from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from app.core.settings import PROJECT_ROOT

router = APIRouter()

AllowedVoice = Literal[
    'zh-CN-YunyangNeural',
    'zh-CN-XiaoxiaoNeural',
    'zh-CN-YunxiNeural',
    'zh-CN-XiaoyiNeural',
]

TTS_CACHE_DIR = PROJECT_ROOT / 'data' / 'tts_cache'


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    voice: AllowedVoice = 'zh-CN-YunyangNeural'
    rate: str = Field(default='+0%', pattern=r'^[+-]\d{1,2}%$')


@router.post('/tts', include_in_schema=False)
async def synthesize_speech(payload: TtsRequest) -> Response:
    clean_text = ' '.join(payload.text.split()).strip()
    if not clean_text:
        raise HTTPException(status_code=422, detail='朗读文本不能为空')

    cache_key = hashlib.sha256(f'{payload.voice}|{payload.rate}|{clean_text}'.encode('utf-8')).hexdigest()[:32]
    TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file: Path = TTS_CACHE_DIR / f'{cache_key}.mp3'

    if cache_file.exists() and cache_file.stat().st_size > 128:
        return Response(
            content=cache_file.read_bytes(),
            media_type='audio/mpeg',
            headers={'X-TTS-Cache': 'hit', 'X-TTS-Voice': payload.voice},
        )

    try:
        import edge_tts
    except ImportError as exc:
        raise HTTPException(status_code=503, detail='未安装 edge-tts 语音库') from exc

    try:
        communicate = edge_tts.Communicate(clean_text, payload.voice, rate=payload.rate)
        chunks: list[bytes] = []
        async for chunk in communicate.stream():
            if chunk.get('type') == 'audio' and chunk.get('data'):
                chunks.append(chunk['data'])
        audio_bytes = b''.join(chunks)
        if len(audio_bytes) < 128:
            raise RuntimeError('未收到有效音频流')
        cache_file.write_bytes(audio_bytes)
        return Response(
            content=audio_bytes,
            media_type='audio/mpeg',
            headers={'X-TTS-Cache': 'miss', 'X-TTS-Voice': payload.voice},
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f'神经语音合成暂不可用：{exc}') from exc
