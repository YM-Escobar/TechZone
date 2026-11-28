"""Coincidencia de preguntas frecuentes: tokens ponderados + similitud difusa (difflib), sin IA."""
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Protocol

from app.Services.chatbot.normalize import normalize, stem, tokens


class FaqLike(Protocol):
    id: int
    question: str
    variants: list[str]
    keywords: list[str]
    order: int


@dataclass
class Match:
    entry: FaqLike
    score: float


def _overlap(query: set[str], candidate: set[str]) -> float:
    if not query or not candidate:
        return 0.0
    common = len(query & candidate)
    # Media entre cobertura de la pregunta del usuario y de la candidata
    return 0.6 * common / len(query) + 0.4 * common / len(candidate)


def score_entry(query_text: str, entry: FaqLike) -> float:
    query_norm = normalize(query_text)
    query_tokens = {stem(t) for t in query_norm.split()}
    if not query_tokens:
        return 0.0
    best = 0.0
    for phrase in [entry.question, *entry.variants]:
        phrase_norm = normalize(phrase)
        lexical = _overlap(query_tokens, {stem(t) for t in phrase_norm.split()})
        fuzzy = SequenceMatcher(None, query_norm, phrase_norm).ratio()
        best = max(best, 0.65 * lexical + 0.35 * fuzzy)
    keywords = {stem(k) for keyword in entry.keywords for k in tokens(keyword)}
    if keywords:
        hits = len(query_tokens & keywords)
        best += min(0.25, 0.1 * hits)
    return min(1.0, best)


def rank(query_text: str, entries: list[FaqLike], limit: int = 3) -> list[Match]:
    matches = [Match(entry, score_entry(query_text, entry)) for entry in entries]
    matches.sort(key=lambda m: (-m.score, m.entry.order, m.entry.id))
    return matches[:limit]
