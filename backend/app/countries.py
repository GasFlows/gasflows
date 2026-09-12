"""Shared ISO-3166 alpha-2 -> country name resolution, used by every source
so country names line up across JODI, ALSI, and the curated terminal/project
datasets (all keyed by the same pycountry-derived name)."""

import pycountry

# pycountry's canonical name differs from common usage for a few LNG-relevant
# countries; override those so labels read naturally on the dashboard.
_OVERRIDES = {
    "RU": "Russia",
    "KR": "South Korea",
    "IR": "Iran",
    "TW": "Taiwan",
    "VE": "Venezuela",
    "BN": "Brunei",
    "CG": "Congo",
}


def country_name(iso2: str) -> str | None:
    if iso2 in _OVERRIDES:
        return _OVERRIDES[iso2]
    try:
        c = pycountry.countries.get(alpha_2=iso2)
        return c.name if c else None
    except LookupError:
        return None
