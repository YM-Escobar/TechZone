"""Límite de peticiones en ventanas fijas guardado en la base de datos (sirve con varias instancias o serverless)."""
import time

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import TooManyRequestsError
from app.Models.chatbot import RateLimitWindow


class RateLimiter:
    def __init__(self, db: Session):
        self.db = db

    def hit(self, key: str, limit: int, window_seconds: int, message: str) -> int:
        """Suma una petición; lanza 429 si la clave pasa el límite en la ventana actual."""
        start = int(time.time()) // window_seconds * window_seconds
        row = self.db.scalar(select(RateLimitWindow).where(RateLimitWindow.key == key, RateLimitWindow.window_start == start))
        if row is None:
            row = RateLimitWindow(key=key, window_start=start, count=0)
            self.db.add(row)
            try:
                self.db.flush()
            except IntegrityError:
                # Otra instancia creó la fila al mismo tiempo
                self.db.rollback()
                row = self.db.scalar(select(RateLimitWindow).where(RateLimitWindow.key == key, RateLimitWindow.window_start == start))
        row.count += 1
        # Limpieza de ventanas vencidas (barata: solo filas viejas)
        self.db.execute(delete(RateLimitWindow).where(RateLimitWindow.window_start < start - window_seconds * 2))
        self.db.commit()
        if row.count > limit:
            raise TooManyRequestsError(message)
        return row.count
