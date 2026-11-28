"""Carga la base de conocimiento del asistente desde seed/faq/faq.json (idempotente).

Uso (desde backend/):
    python -m app.db.seed_faq            # crea o actualiza
    python -m app.db.seed_faq --dry-run  # solo valida
Una entrada se identifica por su pregunta: si ya existe se actualiza.
"""
import argparse
import json
import sys
from pathlib import Path

from sqlalchemy import select

from app.db.session import SessionLocal
from app.Models.chatbot import FaqEntry
from app.Schema.chatbot_schema import FaqEntryIn

FAQ_FILE = Path(__file__).resolve().parents[2] / "seed" / "faq" / "faq.json"


def load_entries(path: Path = FAQ_FILE) -> list[FaqEntryIn]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    return [FaqEntryIn(**item, order=index) for index, item in enumerate(raw)]


def seed_faq(db, entries: list[FaqEntryIn]) -> dict[str, int]:
    stats = {"creadas": 0, "actualizadas": 0}
    for data in entries:
        values = data.model_dump()
        existing = db.scalar(select(FaqEntry).where(FaqEntry.question == data.question))
        if existing is None:
            db.add(FaqEntry(**values))
            stats["creadas"] += 1
        else:
            for field, value in values.items():
                setattr(existing, field, value)
            stats["actualizadas"] += 1
    db.commit()
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Carga la base de conocimiento del asistente")
    parser.add_argument("--dry-run", action="store_true", help="Solo valida el archivo")
    args = parser.parse_args(argv)
    entries = load_entries()
    questions = [e.question for e in entries]
    duplicates = {q for q in questions if questions.count(q) > 1}
    if duplicates:
        print(f"Preguntas repetidas: {duplicates}", file=sys.stderr)
        return 1
    print(f"FAQ: {len(entries)} entradas en {len({e.category for e in entries})} categorías")
    if args.dry_run:
        return 0
    with SessionLocal() as db:
        print("Listo:", seed_faq(db, entries))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
