"""Shrinks the map file to country shapes with one reliable code."""
import json

from load import PROJECT

# Kosovo has no official ISO code; the World Bank uses XKX.
WORLD_BANK_CODES = {"KOS": "XKX"}


def country_code(properties):
    """ISO_A3 is "-99" for France and Norway, so use the corrected field first."""
    code = properties["ISO_A3_EH"]
    if code == "-99":
        code = properties["ADM0_A3"]
    return WORLD_BANK_CODES.get(code, code)


def build_world():
    text = (PROJECT / "countries.geojson").read_text(encoding="utf-8")
    shapes = json.loads(text)["features"]
    features = [
        {
            "type": "Feature",
            "properties": {"iso3": country_code(shape["properties"])},
            "geometry": shape["geometry"],
        }
        for shape in shapes
    ]
    return {"type": "FeatureCollection", "features": features}
