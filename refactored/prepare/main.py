"""Creates data.json and world.json. Run: python refactored/prepare/main.py"""
import json

from economy import build_economy
from load import TABLES, load_results, load_table
from medals import count_athlete_medals, count_medals
from world_map import build_world

MEDAL_TYPES = ["Gold", "Silver", "Bronze"]


def build_participants(results):
    """One row per athlete, Games, country and sport, however many events."""
    keys = ["Year", "Season", "NOC", "Sport", "ID"]
    return results.drop_duplicates(keys)[keys + ["Sex", "Age"]].sort_values(keys)


def build_lists(results):
    """The lists that the tables point into by position."""
    games = results[["Year", "Season"]].drop_duplicates().sort_values(["Year", "Season"])
    nocs = load_table("noc_table.csv")
    sports = load_table("sports_table.csv")
    return {
        "games": [{"year": int(year), "season": season.lower()}
                  for year, season in games.itertuples(index=False)],
        "countries": [{"noc": row.noc, "name": row.name, "iso3": row.iso3 or None,
                       "continent": row.continent or None,
                       "historical": row.historical == "yes"}
                      for row in nocs.itertuples(index=False)],
        "sports": sports.to_dict("records"),
    }


def to_columns(table, lists):
    """Replace names by list positions and store the table column by column."""
    games = {(g["year"], g["season"]): i for i, g in enumerate(lists["games"])}
    countries = {c["noc"]: i for i, c in enumerate(lists["countries"])}
    sports = {s["sport"]: i for i, s in enumerate(lists["sports"])}
    columns = {
        "games": [games[key] for key in zip(table["Year"], table["Season"].str.lower())],
        "country": [countries[noc] for noc in table["NOC"]],
    }
    if "Sport" in table:
        columns["sport"] = [sports[sport] for sport in table["Sport"]]
    if "Medal" in table:
        columns["type"] = [MEDAL_TYPES.index(medal) for medal in table["Medal"]]
    if "ID" in table:
        columns["athlete"] = table["ID"].tolist()
    if "count" in table:
        columns["count"] = table["count"].tolist()
    return columns


def whole_numbers(values):
    """JSON has no NaN, so a missing value becomes null."""
    return [None if value != value else int(value) for value in values]


def build_data():
    results = load_results()
    lists = build_lists(results)
    participants = build_participants(results)
    economy = build_economy(results, load_table("noc_table.csv"))
    medalists = results[results["Medal"].notna()].drop_duplicates("ID")
    return {
        **lists,
        "medals": to_columns(count_medals(results), lists),
        "athleteMedals": to_columns(count_athlete_medals(results), lists),
        "athleteNames": dict(zip(medalists["ID"].tolist(), medalists["Name"])),
        "participants": {
            **to_columns(participants, lists),
            "female": (participants["Sex"] == "F").astype(int).tolist(),
            "age": whole_numbers(participants["Age"]),
        },
        "economy": {
            **to_columns(economy, lists),
            "gdp": whole_numbers(economy["gdp"]),
            "population": whole_numbers(economy["population"]),
        },
    }


def write_json(name, content):
    path = TABLES / name
    text = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    print(f"{name}: {path.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    write_json("data.json", build_data())
    write_json("world.json", build_world())
