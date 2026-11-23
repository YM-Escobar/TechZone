class AppError(Exception):
    """Error de negocio; main.py lo convierte en una respuesta HTTP."""

    status_code = 400

    def __init__(self, detail: str, extra: dict | None = None):
        self.detail = detail
        # Campos adicionales opcionales en el cuerpo de la respuesta (p. ej. presupuesto mínimo)
        self.extra = extra or {}
        super().__init__(detail)


class BadRequestError(AppError):
    status_code = 400


class UnauthorizedError(AppError):
    status_code = 401


class ForbiddenError(AppError):
    status_code = 403


class NotFoundError(AppError):
    status_code = 404


class ConflictError(AppError):
    status_code = 409


class TooManyRequestsError(AppError):
    status_code = 429
