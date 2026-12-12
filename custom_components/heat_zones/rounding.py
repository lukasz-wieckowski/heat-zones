"""One rounding for every temperature Heat Zones shows or sends: the way Home Assistant's frontend and the card do it.

The frontend formats numbers with `Intl.NumberFormat`, which rounds the number as it is written (its shortest
decimal form) and takes halves away from zero: 22.25 → 22.3, 22.15 → 22.2, −0.25 → −0.3. Python's `round()` takes
halves to the even digit and works on the binary value, so `round(22.25, 1)` is 22.2 and `round(22.15, 1)` is 22.1.
Rounded with `round()`, the zone would say 22.2 next to a room that the card shows as 22.3 from the same reading.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal
import math


def round_half_up(value: float, step: float = 0.1) -> float:
    """`value` to the nearest multiple of `step` (tenths by default), halves away from zero, as the card rounds."""
    if not math.isfinite(value):
        return value
    unit = Decimal(repr(step))
    return float((Decimal(repr(value)) / unit).quantize(Decimal(1), ROUND_HALF_UP) * unit)
