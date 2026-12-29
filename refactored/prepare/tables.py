"""Arranges all results in the format of data.json (PLAN.md, section 5)."""
import pandas as pd

from economy import build_economy
from load import load_table
from medals import count_athlete_medals, count_medals

MEDAL_TYPES = ["Gold", "Silver", "Bronze"]


def build_data(results):
    games = list_games(results)
    countries = list_countries()
    sports = load_table("sports_table.csv").to_dict("records")

    def columns(table):
        return to_columns(table, games, countries, sports)

    participants = list_participants(results)
    economy = build_economy(results, load_table("noc_table.csv"))
    return {
        "games": games,
        "countries": countries,
        "sports": sports,
        "medals": columns(count_medals(results)),
        "athleteMedals": columns(count_athlete_medals(results)),
        "athleteNames": name_medalists(results),
        "participants": {
            **columns(participants),
            "female": (participants["Sex"] == "F").astype(int).tolist(),
            "age": to_whole_numbers(participants["Age"]),
        },
        "economy": {
            **columns(economy),
            "gdp": to_whole_numbers(economy["gdp"]),
            "population": to_whole_numbers(economy["population"]),
        },
    }


def list_games(results):
    games = results[["Year", "Season"]].drop_duplicates().sort_values(["Year", "Season"])
    return [
        {"year": int(year), "season": season.lower()}
        for year, season in games.itertuples(index=False)
    ]


def list_countries():
    return [
        {
            "noc": row["noc"],
            "name": row["name"],
            "iso3": row["iso3"] or None,
            "continent": row["continent"] or None,
            "historical": row["historical"] == "yes",
        }
        for row in load_table("noc_table.csv").to_dict("records")
    ]


def list_participants(results):
    """One row per athlete, Games, country and sport, however many events."""
    keys = ["Year", "Season", "NOC", "Sport", "ID"]
    participants = results.drop_duplicates(keys).sort_values(keys)
    return participants[keys + ["Sex", "Age"]]


def name_medalists(results):
    medalists = results[results["Medal"].notna()].drop_duplicates("ID")
    return dict(zip(medalists["ID"].tolist(), medalists["Name"]))


def to_columns(table, games, countries, sports):
    """Store a table column by column, with list positions instead of names."""
    games_position = {
        (item["year"], item["season"]): position for position, item in enumerate(games)
    }
    country_position = {item["noc"]: position for position, item in enumerate(countries)}
    sport_position = {item["sport"]: position for position, item in enumerate(sports)}

    games_keys = zip(table["Year"], table["Season"].str.lower())
    columns = {
        "games": [games_position[key] for key in games_keys],
        "country": [country_position[noc] for noc in table["NOC"]],
    }
    # The economy table has none of these columns, the others have some of them.
    if "Sport" in table:
        columns["sport"] = [sport_position[sport] for sport in table["Sport"]]
    if "Medal" in table:
        columns["type"] = [MEDAL_TYPES.index(medal) for medal in table["Medal"]]
    if "ID" in table:
        columns["athlete"] = table["ID"].tolist()
    if "count" in table:
        columns["count"] = table["count"].tolist()
    return columns


def to_whole_numbers(values):
    """JSON has no "missing number", so a missing value becomes null."""
    return [None if pd.isna(value) else int(value) for value in values]
