"""冻结分词与RRF；不在独立评测集上调参。"""
import re

TOKENIZER = {'name': 'han-unigram-bigram-ascii-v1', 'k1': 1.5, 'b': 0.75, 'epsilon': 0.25}


def tokenize(text: str) -> list[str]:
    result = []
    for part in re.findall(r'[\u4e00-\u9fff]+|[a-zA-Z_][a-zA-Z_0-9]*|\d+(?:\.\d+)?', text.lower()):
        if '\u4e00' <= part[0] <= '\u9fff':
            result.extend(part)
            result.extend(part[i:i + 2] for i in range(len(part) - 1))
        else:
            result.append(part)
    return result


def lexical_rank(query: str, documents: dict[str, str], eligible: set[str]) -> list[str]:
    from rank_bm25 import BM25Okapi
    ids = sorted(documents)
    if not ids:
        return []
    tokens = [tokenize(documents[key]) for key in ids]
    terms = tokenize(query)
    if not terms or not any(tokens):
        return []
    model = BM25Okapi(tokens, k1=1.5, b=0.75, epsilon=0.25)
    scores = model.get_scores(terms)
    matches = [i for i, key in enumerate(ids) if key in eligible and set(terms).intersection(tokens[i])]
    return [ids[i] for i in sorted(matches, key=lambda i: (-scores[i], ids[i]))[:10]]


def rrf(dense: list[str], lexical: list[str]) -> list[tuple[str, float]]:
    scores = {}
    for ranking in (dense[:10], lexical[:10]):
        for rank, key in enumerate(dict.fromkeys(ranking), 1):
            scores[key] = scores.get(key, 0.0) + 1 / (60 + rank)
    return sorted(scores.items(), key=lambda pair: (-pair[1], pair[0]))[:5]
