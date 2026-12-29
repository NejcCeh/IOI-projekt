"""Checks data.js and world.js. Run: python -m pytest refactored/prepare"""
import json

import pandas as pd
import pytest

from load import GDP_FILE, POPULATION_FILE, TABLES, load_results, load_table, load_world_bank
from medals import count_medals

OLYMPEDIA = "https://www.olympedia.org"
# (country, year, season, gold, silver, bronze, source). Read on 29 December 2026.
KNOWN_TOTALS = [
    ("USA", 1984, "summer", 83, 61, 30, f"{OLYMPEDIA}/editions/21"),  # tie
    ("USA", 2000, "summer", 37, 24, 32, f"{OLYMPEDIA}/editions/25"),  # two ties
    ("URS", 1988, "summer", 55, 31, 46, f"{OLYMPEDIA}/editions/22"),  # tie, historical
    ("GDR", 1988, "summer", 37, 35, 30, f"{OLYMPEDIA}/editions/22"),
    ("NOR", 2002, "winter", 13, 5, 7, f"{OLYMPEDIA}/editions/47"),    # shared gold
    ("NOR", 1992, "winter", 9, 6, 5, f"{OLYMPEDIA}/countries/NOR"),   # Dæhlie added
    ("NOR", 1994, "winter", 10, 11, 5, f"{OLYMPEDIA}/countries/NOR"),
    ("NOR", 1998, "winter", 10, 10, 5, f"{OLYMPEDIA}/countries/NOR"),
    ("USA", 2016, "summer", 46, 37, 38, f"{OLYMPEDIA}/editions/59"),
    ("SLO", 2014, "winter", 2, 2, 4, f"{OLYMPEDIA}/editions/58"),
]


def read_script(name):
    """The content of a data file without the JavaScript around it."""
    text = (TABLES / f"{name}.js").read_text(encoding="utf-8")
    return json.loads(text.removeprefix(f"App.{name} = ").removesuffix(";\n"))


@pytest.fixture(scope="module")
def data():
    return read_script("data")


def decode(data, table):
    """Turn list positions back into readable values."""
    rows = pd.DataFrame(data[table])
    rows["year"] = [data["games"][i]["year"] for i in rows["games"]]
    rows["season"] = [data["games"][i]["season"] for i in rows["games"]]
    rows["country"] = [data["countries"][i]["noc"] for i in rows["country"]]
    if "sport" in rows:
        rows["sport"] = [data["sports"][i]["sport"] for i in rows["sport"]]
    return rows


def medals_by_type(rows):
    return [int(rows.loc[rows["type"] == kind, "count"].sum()) for kind in range(3)]


@pytest.mark.parametrize("noc,year,season,gold,silver,bronze,source", KNOWN_TOTALS)
def test_known_totals(data, noc, year, season, gold, silver, bronze, source):
    medals = decode(data, "medals")
    rows = medals[(medals["country"] == noc) & (medals["year"] == year)
                  & (medals["season"] == season)]
    assert medals_by_type(rows) == [gold, silver, bronze], source


def test_team_dressage_2008_counts_once(data):
    # Golds only: silver and bronze were reallocated after our file was made.
    medals = decode(data, "medals")
    rows = medals[(medals["country"] == "GER") & (medals["year"] == 2008)]
    assert medals_by_type(rows)[0] == 16, f"{OLYMPEDIA}/editions/53"


def test_daehlie_career(data):
    athlete = next(int(key) for key, name in data["athleteNames"].items()
                   if name == "Bjørn Dæhlie")
    medals = decode(data, "athleteMedals")
    rows = medals[medals["athlete"] == athlete]
    assert medals_by_type(rows) == [8, 4, 0], f"{OLYMPEDIA}/athletes/85378"


def test_daehlie_relays_do_not_change_country_totals():
    results = load_results()
    is_relay = (results["Name"] == "Bjørn Dæhlie") & results["Event"].str.contains("Relay")
    assert is_relay.sum() == 3
    with_relays, without_relays = count_medals(results), count_medals(results[~is_relay])
    pd.testing.assert_frame_equal(with_relays, without_relays)


def test_scope(data):
    assert len(data["games"]) == 50
    assert 1906 not in [games["year"] for games in data["games"]]
    assert "Art Competitions" not in [sport["sport"] for sport in data["sports"]]


def test_hand_tables_match_the_results():
    results = load_results()
    nocs = load_table("noc_table.csv")
    sports = load_table("sports_table.csv")
    assert sorted(nocs["noc"]) == sorted(results["NOC"].unique())
    assert sorted(sports["sport"]) == sorted(results["Sport"].unique())
    assert nocs["name"].is_unique and (nocs["name"] != "").all()
    assert sports["name"].is_unique and (sports["name"] != "").all()
    assert set(nocs.loc[nocs["continent"] == "", "noc"]) == {"IOA", "ROT"}
    current = nocs[nocs["historical"] == "no"]
    assert current["iso3"].is_unique and (current["iso3"] != "").all()


def test_name_fixes_only_restore_lost_letters():
    raw = pd.read_csv(TABLES.parents[1] / "data" / "athlete_events.csv")
    raw_names = raw.drop_duplicates("ID").set_index("ID")["Name"]
    for fix in load_table("name_fixes.csv").itertuples():
        without_special = fix.Name.encode("ascii", "ignore").decode()
        assert without_special == raw_names[fix.ID]


def test_economy_matches_the_world_bank(data):
    iso3 = {country["noc"]: country["iso3"] for country in data["countries"]}
    economy = decode(data, "economy")
    for column, filename in [("gdp", GDP_FILE), ("population", POPULATION_FILE)]:
        source = load_world_bank(filename)
        for row in economy.to_dict("records"):
            expected = source.get((iso3[row["country"]], row["year"]))
            actual = None if pd.isna(row[column]) else row[column]
            assert actual == (None if expected is None else int(expected))


def test_economy_has_a_row_for_every_participation(data):
    economy = decode(data, "economy")
    participants = decode(data, "participants")
    keys = ["games", "country"]
    expected = set(participants[keys].itertuples(index=False, name=None))
    assert set(economy[keys].itertuples(index=False, name=None)) == expected


def test_every_medal_belongs_to_a_participation(data):
    # The page adds up medals along the rows of "economy"; a medal without a row
    # there would silently disappear from the charts.
    medals = pd.DataFrame(data["medals"])
    economy = pd.DataFrame(data["economy"])
    keys = ["games", "country"]
    with_medals = set(medals[keys].itertuples(index=False, name=None))
    taking_part = set(economy[keys].itertuples(index=False, name=None))
    assert with_medals <= taking_part


def test_economy_has_no_value_where_none_exists(data):
    nocs = {country["noc"]: country for country in data["countries"]}
    economy = decode(data, "economy")
    has_value = economy["gdp"].notna() | economy["population"].notna()
    known = economy[has_value]
    assert known["year"].min() == 1960
    assert not any(nocs[noc]["historical"] for noc in known["country"])
    current = {noc for noc, country in nocs.items() if not country["historical"]}
    assert current - set(known["country"]) == {"TPE", "COK"}


def test_distinct_athletes(data):
    # Our own reference value: summing over the Games would give 1941.
    people = decode(data, "participants")
    judo = people[(people["sport"] == "Judo") & people["year"].between(2000, 2016)]
    assert len(judo) == 1941
    assert judo["athlete"].nunique() == 1410


def test_no_duplicate_rows(data):
    for table, keys in [
        ("medals", ["games", "country", "sport", "type"]),
        ("athleteMedals", ["games", "country", "sport", "type", "athlete"]),
        ("participants", ["games", "country", "sport", "athlete"]),
        ("economy", ["games", "country"]),
    ]:
        assert not pd.DataFrame(data[table]).duplicated(keys).any(), table


def test_map_codes():
    codes = [shape["properties"]["iso3"] for shape in read_script("world")["features"]]
    assert "-99" not in codes and len(codes) == len(set(codes))
    assert {"FRA", "NOR", "XKX", "SVN"} <= set(codes)
