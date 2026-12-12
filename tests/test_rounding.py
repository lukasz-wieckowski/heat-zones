"""Temperatures are rounded the way the card and Home Assistant's frontend show them: halves away from zero."""

from __future__ import annotations

import json
import math
import shutil
import subprocess

import pytest

from custom_components.heat_zones.rounding import round_half_up


@pytest.mark.parametrize(
    ("value", "step", "expected"),
    [
        (22.25, 0.1, 22.3),  # round(22.25, 1) is 22.2: halves to even
        (21.35, 0.1, 21.4),
        (22.15, 0.1, 22.2),  # round(22.15, 1) is 22.1: the binary value is a little below 22.15
        (22.45, 0.1, 22.5),
        (22.24, 0.1, 22.2),
        (22.0, 0.1, 22.0),
        (-0.25, 0.1, -0.3),  # a learned room offset: away from zero, as the card shows it
        (-0.15, 0.1, -0.2),
        (21.25, 0.5, 21.5),  # a thermostat step: round(42.5) * 0.5 is 21.0
        (21.75, 0.5, 22.0),
        (21.2, 0.5, 21.0),
        (20.5, 1, 21.0),
    ],
)
def test_halves_away_from_zero(value: float, step: float, expected: float) -> None:
    assert round_half_up(value, step) == expected


def test_not_a_number_stays() -> None:
    assert math.isinf(round_half_up(math.inf))
    assert math.isnan(round_half_up(math.nan))


@pytest.mark.skipif(shutil.which("node") is None, reason="needs Node.js")
def test_same_as_the_card() -> None:
    """The card formats with `toLocaleString(language, { maximumFractionDigits: 1 })` (frontend/src/i18n.ts)."""
    values = [round(x * 0.05, 2) for x in range(-100, 701)]  # −5.00 … 35.00 by 0.05, all the halves included
    script = (
        "const v = JSON.parse(process.argv[1]);"
        'console.log(JSON.stringify(v.map((x) => Number(x.toLocaleString("en", '
        "{ maximumFractionDigits: 1, useGrouping: false })))));"
    )
    out = subprocess.run(["node", "-e", script, json.dumps(values)], capture_output=True, text=True, check=True)
    card = json.loads(out.stdout)
    ours = [round_half_up(x) for x in values]
    assert [(x, c, o) for x, c, o in zip(values, card, ours, strict=True) if c != o] == []
    assert [x for x in values if round(x, 1) != round_half_up(x)]  # round() disagrees with the card on some
