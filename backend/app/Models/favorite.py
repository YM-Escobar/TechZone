from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base

if TYPE_CHECKING:
    from app.Models.build import Build
    from app.Models.product import Product


class Favorite(Base):
    """RF-009: un favorito apunta a un producto o a una build, nunca a los dos."""

    __tablename__ = "favorites"
    __table_args__ = (
        CheckConstraint(
            "(product_id IS NULL) <> (build_id IS NULL)", name="ck_favorites_product_xor_build"
        ),
        UniqueConstraint("user_id", "product_id", name="uq_favorites_user_product"),
        UniqueConstraint("user_id", "build_id", name="uq_favorites_user_build"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    build_id: Mapped[int | None] = mapped_column(ForeignKey("builds.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    product: Mapped["Product | None"] = relationship(lazy="selectin")
    build: Mapped["Build | None"] = relationship(lazy="selectin")
