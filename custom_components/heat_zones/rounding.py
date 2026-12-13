from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
import math


def round_half_up(value: float, step: float = 0.1) -> float:
    if not math.isfinite(value):
        return value
    unit = Decimal(repr(step))
    return float((Decimal(repr(value)) / unit).quantize(Decimal(1), ROUND_HALF_UP) * unit)
