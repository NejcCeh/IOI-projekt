import json

import numpy as np
import pandas as pd


def load_candidate():
    with open("olympics-data.candidate.json", encoding="utf-8") as file:
        return json.load(file)


def test_candidate_keys_and_reference_results():
    tables = load_candidate()
    country_editions = pd.DataFrame(tables["countryEditions"])

    assert not country_editions.duplicated(["edition_id", "country_id"]).any()
    usa = country_editions[
        (country_editions["edition_id"] == "2016-summer") &
        (country_editions["country_id"] == "USA")
    ].iloc[0]
    assert tuple(usa[["gold", "silver", "bronze", "medal_count"]]) == (46, 37, 38, 121)

    norway = country_editions[
        (country_editions["edition_id"] == "2014-winter") &
        (country_editions["country_id"] == "NOR")
    ].iloc[0]
    assert tuple(norway[["gold", "silver", "bronze", "medal_count"]]) == (11, 5, 10, 26)


def test_candidate_unique_keys_and_normalized_values():
    tables = load_candidate()
    country_editions = pd.DataFrame(tables["countryEditions"])
    country_sports = pd.DataFrame(tables["countrySports"])
    edition_stats = pd.DataFrame(tables["editionStats"])
    sport_editions = pd.DataFrame(tables["sportEditions"])

    assert not country_sports.duplicated(["edition_id", "country_id", "sport"]).any()
    assert not edition_stats.duplicated(["edition_id"]).any()
    assert not sport_editions.duplicated(["edition_id", "sport"]).any()

    population = country_editions["population"].gt(0)
    expected = (
        country_editions.loc[population, "medal_count"] * 1000000
        / country_editions.loc[population, "population"]
    )
    assert np.allclose(expected, country_editions.loc[population, "medals_per_million"])

    athletes = country_editions["athlete_count"].gt(0)
    expected = (
        country_editions.loc[athletes, "medal_count"] * 100
        / country_editions.loc[athletes, "athlete_count"]
    )
    assert np.allclose(expected, country_editions.loc[athletes, "medals_per_100_athletes"])


def test_candidate_2016_coverage_and_finite_values():
    tables = load_candidate()
    edition_2016 = pd.DataFrame(tables["countryEditions"])
    edition_2016 = edition_2016[edition_2016["edition_id"] == "2016-summer"]
    assert len(edition_2016) == 207
    assert int(edition_2016["gdp"].notna().sum()) == 192
    assert int(edition_2016["population"].notna().sum()) == 195
    assert int(edition_2016["ambiguous_gdp"].sum()) == 2

    edition_stats = pd.DataFrame(tables["editionStats"])
    assert edition_stats["edition_id"].str.fullmatch(r"\d{4}-(summer|winter)").all()


def test_candidate_gdp_per_capita_and_cross_table_medals():
    tables = load_candidate()
    country_editions = pd.DataFrame(tables["countryEditions"])
    country_sports = pd.DataFrame(tables["countrySports"])
    sport_editions = pd.DataFrame(tables["sportEditions"])

    valid_gdp = country_editions["gdp_per_capita"].notna()
    expected_gdp = (
        country_editions.loc[valid_gdp, "gdp"]
        / country_editions.loc[valid_gdp, "population"]
    )
    assert np.allclose(expected_gdp, country_editions.loc[valid_gdp, "gdp_per_capita"])

    total = int(country_editions["medal_count"].sum())
    assert int(country_sports["medal_count"].sum()) == total
    assert int(sport_editions["medal_count"].sum()) == total


def test_historical_delegation_display_names():
    tables = load_candidate()
    country_editions = pd.DataFrame(tables["countryEditions"])
    names = dict(zip(
        country_editions["country_id"],
        country_editions["country_name"],
    ))
    assert names["URS"] == "Soviet Union"
    assert names["YUG"] == "Yugoslavia"
    assert names["GDR"] == "East Germany"
    assert names["FRG"] == "West Germany"
    assert names["TCH"] == "Czechoslovakia"
