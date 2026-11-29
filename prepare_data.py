import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
OUTPUT = ROOT / "olympics-data.js"
MEDALS = ("Gold", "Silver", "Bronze")
AGE_GROUPS = (
    ("<15", 0, 15),
    ("15–19", 15, 20),
    ("20–24", 20, 25),
    ("25–29", 25, 30),
    ("30–34", 30, 35),
    ("35–39", 35, 40),
    ("40+", 40, 1000),
)


def normalize_name(value):
    return re.sub(r"[^a-z0-9]", "", value.lower())


def read_noc_regions():
    with (DATA_DIR / "noc_regions.csv").open(encoding="utf-8-sig", newline="") as file:
        return {row["NOC"]: row["region"] for row in csv.DictReader(file)}


def read_gdp():
    path = DATA_DIR / "API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv"
    with path.open(encoding="utf-8-sig", newline="") as file:
        rows = csv.reader(file)
        header = next(row for row in rows if "Country Name" in row and "Country Code" in row)
        year_columns = {
            int(value): index
            for index, value in enumerate(header)
            if value.isdigit() and len(value) == 4
        }
        country_values = {}
        for row in rows:
            if len(row) <= max(year_columns.values(), default=0) or not row[0]:
                continue
            country_values[row[0]] = row

    aliases = {
        "Antigua": "Antigua and Barbuda",
        "Bahamas": "Bahamas, The",
        "Boliva": "Bolivia",
        "Brunei": "Brunei Darussalam",
        "Cape Verde": "Cabo Verde",
        "Czech Republic": "Czechia",
        "Democratic Republic of the Congo": "Congo, Dem. Rep.",
        "Egypt": "Egypt, Arab Rep.",
        "Gambia": "Gambia, The",
        "Ivory Coast": "Cote d'Ivoire",
        "Kyrgyzstan": "Kyrgyz Republic",
        "Laos": "Lao PDR",
        "Macedonia": "North Macedonia",
        "Micronesia": "Micronesia, Fed. Sts.",
        "North Korea": "Korea, Dem. People's Rep.",
        "Republic of Congo": "Congo, Rep.",
        "Russia": "Russian Federation",
        "Saint Kitts": "St. Kitts and Nevis",
        "Saint Vincent": "St. Vincent and the Grenadines",
        "Slovakia": "Slovak Republic",
        "South Korea": "Korea, Rep.",
        "Swaziland": "Eswatini",
        "Syria": "Syrian Arab Republic",
        "Taiwan": "Taiwan, China",
        "Trinidad": "Trinidad and Tobago",
        "Turkey": "Turkiye",
        "UK": "United Kingdom",
        "USA": "United States",
        "Venezuela": "Venezuela, RB",
        "Yemen": "Yemen, Rep.",
    }
    country_lookup = {normalize_name(name): name for name in country_values}
    aliases = {normalize_name(key): value for key, value in aliases.items()}

    def country_for_region(region):
        country = aliases.get(normalize_name(region), region)
        return country_lookup.get(normalize_name(country))

    values_by_country = {}
    for country, row in country_values.items():
        values_by_country[country] = {
            year: float(row[index])
            for year, index in year_columns.items()
            if row[index] not in ("", "NA", "..")
        }
    return country_for_region, values_by_country


def empty_edition(year, season):
    return {
        "year": year,
        "season": season,
        "participants": set(),
        "men": set(),
        "women": set(),
        "ageGroups": [0] * len(AGE_GROUPS),
        "ageEntries": 0,
        "sports": set(),
        "events": set(),
        "nocs": set(),
        "medalistEntries": 0,
        "awards": set(),
    }


def main():
    noc_regions = read_noc_regions()
    country_for_region, gdp_values = read_gdp()
    editions = {}
    distinct_athletes = set()
    row_count = 0

    with (DATA_DIR / "athlete_events.csv").open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            row_count += 1
            year = int(row["Year"])
            season = row["Season"]
            edition = editions.setdefault((year, season), empty_edition(year, season))
            athlete_id = row["ID"]
            distinct_athletes.add(athlete_id)
            edition["participants"].add(athlete_id)
            if row["Sex"] == "M":
                edition["men"].add(athlete_id)
            elif row["Sex"] == "F":
                edition["women"].add(athlete_id)

            edition["sports"].add(row["Sport"])
            edition["events"].add((row["Sport"], row["Event"]))
            edition["nocs"].add(row["NOC"])
            if row["Age"] not in ("", "NA"):
                age = int(row["Age"])
                edition["ageEntries"] += 1
                for index, (_, lower, upper) in enumerate(AGE_GROUPS):
                    if lower <= age < upper:
                        edition["ageGroups"][index] += 1
                        break

            medal = row["Medal"]
            if medal in MEDALS:
                edition["medalistEntries"] += 1
                region = noc_regions.get(row["NOC"], row["NOC"])
                edition["awards"].add(
                    (row["NOC"], region, row["Sport"], row["Event"], medal)
                )

    prepared_editions = []
    for (year, season), edition in sorted(editions.items()):
        awards_by_country = defaultdict(Counter)
        awards_by_sport = Counter()
        for _, region, sport, _, medal in edition["awards"]:
            awards_by_country[region][medal] += 1
            awards_by_sport[sport] += 1

        countries = [
            {
                "name": name,
                "gold": counts["Gold"],
                "silver": counts["Silver"],
                "bronze": counts["Bronze"],
                "total": sum(counts.values()),
            }
            for name, counts in awards_by_country.items()
        ]
        countries.sort(key=lambda item: (-item["total"], item["name"]))
        sports = [
            {"name": name, "total": count}
            for name, count in awards_by_sport.items()
        ]
        sports.sort(key=lambda item: (-item["total"], item["name"]))

        gdp_points = []
        for country in countries:
            gdp_country = country_for_region(country["name"])
            gdp = gdp_values.get(gdp_country, {}).get(year)
            if gdp is not None:
                gdp_points.append(
                    {
                        "name": country["name"],
                        "gdp": gdp,
                        "medals": country["total"],
                    }
                )

        prepared_editions.append(
            {
                "year": year,
                "season": season,
                "participants": len(edition["participants"]),
                "men": len(edition["men"]),
                "women": len(edition["women"]),
                "ageGroups": edition["ageGroups"],
                "ageEntries": edition["ageEntries"],
                "sportsCount": len(edition["sports"]),
                "eventsCount": len(edition["events"]),
                "nocsCount": len(edition["nocs"]),
                "medalistEntries": edition["medalistEntries"],
                "countries": countries,
                "sports": sports,
                "gdpPoints": gdp_points,
            }
        )

    payload = {
        "source": {
            "athleteRows": row_count,
            "distinctAthletes": len(distinct_athletes),
            "firstYear": min(edition["year"] for edition in prepared_editions),
            "lastYear": max(edition["year"] for edition in prepared_editions),
            "editionCount": len(prepared_editions),
            "sportCount": len(
                {
                    sport
                    for edition in editions.values()
                    for sport in edition["sports"]
                }
            ),
            "nocCount": len(noc_regions),
            "gdpIndicator": "GDP (current US$)",
        },
        "ageGroups": [label for label, _, _ in AGE_GROUPS],
        "editions": prepared_editions,
    }
    OUTPUT.write_text(
        "window.OLYMPICS_DATA = "
        + json.dumps(payload, ensure_ascii=True, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(
        f"Prepared {len(prepared_editions)} editions and {row_count:,} athlete-event rows "
        f"into {OUTPUT.name} ({OUTPUT.stat().st_size:,} bytes)."
    )


if __name__ == "__main__":
    main()
