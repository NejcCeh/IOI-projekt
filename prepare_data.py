import csv
import json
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

# These NOCs identify historical delegations or federations rather than one
# comparable modern country. They are excluded from GDP comparisons.
AMBIGUOUS_GDP_NOCS = {
    "ANZ", "BOH", "EUN", "FRG", "GDR", "SAA", "SCG", "TCH", "URS",
    "UAR", "WIF", "YUG", "YAR", "YMD", "RHO", "NBO", "NFL", "CRT",
    "IOA", "ROT", "UNK",
}


def normalize_name(value):
    normalized = "".join(character.lower() for character in value if character.isalnum())
    return normalized


def read_noc_regions():
    with (DATA_DIR / "noc_regions.csv").open(encoding="utf-8-sig", newline="") as file:
        mapping = {row["NOC"]: row["region"] for row in csv.DictReader(file)}

    # Modern NOCs and regional delegations should resolve to useful GDP names.
    mapping.update({
        "SGP": "Singapore",
        "SIN": "Singapore",
        "HKG": "Hong Kong",
        "MAL": "Malaysia",
        "MAS": "Malaysia",
    })
    return mapping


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
        "Micronesia": "Micronesia, Fed. St. St.",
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
        "Hong Kong": "Hong Kong SAR, China",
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

    code_lookup = {}
    with (DATA_DIR / "Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv").open(
        encoding="utf-8-sig", newline=""
    ) as file:
        for row in csv.DictReader(file):
            if row.get("TableName") and row.get("Country Code"):
                code_lookup[normalize_name(row["TableName"])] = row["Country Code"]

    return country_for_region, values_by_country, code_lookup


def read_world_bank_values(filename):
    values_by_country = {}
    with (DATA_DIR / filename).open(encoding="utf-8-sig", newline="") as file:
        rows = csv.reader(file)
        header = next(row for row in rows if "Country Name" in row and "Country Code" in row)
        year_columns = {
            int(value): index
            for index, value in enumerate(header)
            if value.isdigit() and len(value) == 4
        }
        for row in rows:
            if len(row) <= max(year_columns.values(), default=0) or not row[0]:
                continue
            values_by_country[row[0]] = {
                year: float(row[index])
                for year, index in year_columns.items()
                if row[index] not in ("", "NA", "..")
            }
    return values_by_country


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
        "countryAthletes": defaultdict(set),
        "sportAthletes": defaultdict(set),
        "eventAthletes": defaultdict(set),
        "sportEvents": defaultdict(set),
        "sportCountryAthletes": defaultdict(set),
        "eventCountryAthletes": defaultdict(set),
        "countryNocs": defaultdict(set),
        "medalAwards": set(),
    }


def edition_id(year, season):
    return f"{year}-{season.lower()}"


def read_medal_team_sizes():
    """Count distinct athletes in each medal result.

    A result with more than one athlete is a team award. This handles
    bobsleigh, sailing, relays and team sports even when event names do not
    contain a team keyword.
    """
    athletes_by_result = defaultdict(set)
    with (DATA_DIR / "athlete_events.csv").open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            if row["Medal"] not in MEDALS:
                continue
            result_key = (
                int(row["Year"]),
                row["Season"],
                row["NOC"],
                row["Sport"],
                row["Event"],
                row["Medal"],
                row["Team"],
            )
            athletes_by_result[result_key].add(row["ID"])
    return {
        result_key: len(athlete_ids)
        for result_key, athlete_ids in athletes_by_result.items()
    }


def is_team_medal(team_sizes, year, season, noc, sport, event, medal, team):
    return team_sizes.get((year, season, noc, sport, event, medal, team), 1) > 1


def medals_per_million(medals, population):
    if population is None or population <= 0:
        return None
    return medals / population * 1000000


def medals_per_100_athletes(medals, athletes):
    if athletes is None or athletes <= 0:
        return None
    return medals / athletes * 100


def gdp_per_capita(gdp, population):
    if gdp is None or population is None or population <= 0:
        return None
    return gdp / population


def main():
    noc_regions = read_noc_regions()
    country_for_region, gdp_values, country_codes = read_gdp()
    population_values = read_world_bank_values(
        "API_SP.POP.TOTL_DS2_en_csv_v2_66.csv"
    )
    team_sizes = read_medal_team_sizes()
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
            region = noc_regions.get(row["NOC"], row["NOC"])

            edition["participants"].add(athlete_id)
            edition["countryAthletes"][region].add(athlete_id)
            edition["countryNocs"][region].add(row["NOC"])
            edition["sportAthletes"][row["Sport"]].add(athlete_id)
            edition["eventAthletes"][(row["Sport"], row["Event"])].add(athlete_id)
            edition["sportEvents"][row["Sport"]].add(row["Event"])
            edition["sportCountryAthletes"][(row["Sport"], region)].add(athlete_id)
            edition["eventCountryAthletes"][(row["Sport"], row["Event"], region)].add(athlete_id)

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
                team_medal = is_team_medal(
                    team_sizes, year, season, row["NOC"], row["Sport"],
                    row["Event"], medal, row["Team"],
                )
                award_key = row["Team"] if team_medal else "athlete:" + athlete_id
                edition["medalAwards"].add(
                    (row["NOC"], region, row["Sport"], row["Event"], medal, award_key)
                )

    country_timeline = defaultdict(lambda: defaultdict(lambda: {
        "editions": 0,
        "gold": 0,
        "silver": 0,
        "bronze": 0,
        "athletes": set(),
    }))
    sport_timeline = defaultdict(list)
    event_timeline = defaultdict(list)

    prepared_editions = []
    for (year, season), edition in sorted(editions.items()):
        awards_by_country = defaultdict(Counter)
        awards_by_sport = Counter()
        sport_awards_by_country = defaultdict(Counter)
        event_awards_by_country = defaultdict(Counter)

        for noc, region, sport, event, medal, award_key in edition["medalAwards"]:
            awards_by_country[region][medal] += 1
            awards_by_sport[sport] += 1
            sport_awards_by_country[(sport, region)][medal] += 1
            event_awards_by_country[(sport, event, region)][medal] += 1

        countries = []
        for name, counts in awards_by_country.items():
            countries.append({
                "name": name,
                "gold": counts["Gold"],
                "silver": counts["Silver"],
                "bronze": counts["Bronze"],
                "total": sum(counts.values()),
            })
        countries.sort(key=lambda item: (-item["total"], item["name"]))

        for name, athletes in edition["countryAthletes"].items():
            country_timeline[name][(year, season)]["editions"] += 1
            country_timeline[name][(year, season)]["athletes"].update(athletes)
            counts = awards_by_country[name]
            country_timeline[name][(year, season)]["gold"] += counts["Gold"]
            country_timeline[name][(year, season)]["silver"] += counts["Silver"]
            country_timeline[name][(year, season)]["bronze"] += counts["Bronze"]

        sports = [
            {
                "name": name,
                "total": awards_by_sport[name],
                "athletes": len(edition["sportAthletes"][name]),
                "events": len(edition["sportEvents"][name]),
            }
            for name in edition["sports"]
        ]
        sports.sort(key=lambda item: (-item["total"], item["name"]))

        events = [
            {
                "sport": sport,
                "name": event,
                "athletes": len(edition["eventAthletes"][(sport, event)]),
                "medals": sum(
                    sum(counts.values())
                    for (s, e, _), counts in event_awards_by_country.items()
                    if s == sport and e == event
                ),
                "countries": {
                    country: [
                        len(edition["eventCountryAthletes"][(sport, event, country)]),
                        event_awards_by_country[(sport, event, country)]["Gold"],
                        event_awards_by_country[(sport, event, country)]["Silver"],
                        event_awards_by_country[(sport, event, country)]["Bronze"],
                    ]
                    for country in edition["countryAthletes"]
                    if (sport, event, country) in edition["eventCountryAthletes"]
                },
            }
            for sport, event in edition["events"]
        ]
        events.sort(key=lambda item: (item["sport"], item["name"]))

        sport_rows = []
        for sport in sorted(edition["sports"]):
            athletes = len(edition["sportAthletes"][sport])
            medals = awards_by_sport[sport]
            country_states = {}
            for country in edition["countryAthletes"]:
                if (sport, country) not in edition["sportCountryAthletes"]:
                    continue
                counts = sport_awards_by_country[(sport, country)]
                country_states[country] = [
                    len(edition["sportCountryAthletes"][(sport, country)]),
                    counts["Gold"],
                    counts["Silver"],
                    counts["Bronze"],
                ]
            sport_rows.append({
                "name": sport,
                "athletes": athletes,
                "medals": medals,
                "events": len(edition["sportEvents"][sport]),
                "countries": country_states,
            })
            sport_timeline[sport].append({
                "year": year,
                "season": season,
                "athletes": athletes,
                "medals": medals,
                "events": len(edition["sportEvents"][sport]),
            })

            event_timeline[(sport, event)].append({
                "year": year,
                "season": season,
                "athletes": len(edition["eventAthletes"][(sport, event)]),
                "medals": medals,
            })

        gdp_points = []
        gdp_valid_count = 0
        gdp_excluded_count = 0
        gdp_missing_count = 0
        population_valid_count = 0
        gdp_per_capita_valid_count = 0
        participating_country_count = len(edition["countryAthletes"])

        for country_name, country_athletes in edition["countryAthletes"].items():
            country_nocs = edition["countryNocs"][country_name]
            if country_nocs and country_nocs.issubset(AMBIGUOUS_GDP_NOCS):
                gdp_excluded_count += 1
                continue
            gdp_country = country_for_region(country_name)
            gdp = gdp_values.get(gdp_country, {}).get(year) if gdp_country else None
            if gdp is None:
                gdp_missing_count += 1
                continue
            medal_counts = awards_by_country[country_name]
            athlete_count = len(country_athletes)
            population = population_values.get(gdp_country, {}).get(year) if gdp_country else None
            if population is not None and population > 0:
                population_valid_count += 1
            medal_total = sum(medal_counts.values())
            gdp_per_capita_value = gdp_per_capita(gdp, population)
            if gdp_per_capita_value is not None:
                gdp_per_capita_valid_count += 1
            gdp_points.append({
                "noc": ",".join(sorted(country_nocs)),
                "name": country_name,
                "iso3": country_codes.get(normalize_name(gdp_country)),
                "gdp": gdp,
                "gdpPerCapita": gdp_per_capita_value,
                "population": population,
                "gold": medal_counts["Gold"],
                "silver": medal_counts["Silver"],
                "bronze": medal_counts["Bronze"],
                "medals": medal_total,
                "athletes": athlete_count,
                "medalsPerMillion": medals_per_million(medal_total, population),
                "medalsPer100Athletes": medals_per_100_athletes(
                    medal_total, athlete_count
                ),
            })
            gdp_valid_count += 1

        prepared_editions.append({
            "editionId": edition_id(year, season),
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
            "events": events,
            "sportMatrix": sport_rows,
            "gdpPoints": gdp_points,
            "gdpMeta": {
                "observationUnit": "country",
                "validCountries": gdp_valid_count,
                "participatingCountries": participating_country_count,
                "excludedCountries": gdp_excluded_count,
                "missingCountries": gdp_missing_count,
                "populationValidCountries": population_valid_count,
                "gdpPerCapitaValidCountries": gdp_per_capita_valid_count,
            },
        })

    country_timeline_payload = {}
    for country in sorted(country_timeline):
        country_timeline_payload[country] = [
            {
                "year": year,
                "season": season,
                "editionId": edition_id(year, season),
                "participants": len(values["athletes"]),
                "gold": values["gold"],
                "silver": values["silver"],
                "bronze": values["bronze"],
                "total": values["gold"] + values["silver"] + values["bronze"],
            }
            for (year, season), values in sorted(country_timeline[country].items())
        ]

    sport_timeline_payload = {
        name: rows
        for name, rows in sorted(sport_timeline.items())
    }
    event_timeline_payload = [
        {
            "sport": sport,
            "name": event,
            "timeline": rows,
        }
        for (sport, event), rows in sorted(event_timeline.items())
    ]

    payload = {
        "source": {
            "athleteRows": row_count,
            "distinctAthletes": len(distinct_athletes),
            "firstYear": min(edition["year"] for edition in prepared_editions),
            "lastYear": max(edition["year"] for edition in prepared_editions),
            "editionCount": len(prepared_editions),
            "sportCount": len({
                sport
                for edition in editions.values()
                for sport in edition["sports"]
            }),
            "nocCount": len(noc_regions),
            "gdpIndicator": "GDP (current US$)",
            "populationIndicator": "Population, total (SP.POP.TOTL)",
        },
        "ageGroups": [label for label, _, _ in AGE_GROUPS],
        "editions": prepared_editions,
        "countryTimeline": country_timeline_payload,
        "sportTimeline": sport_timeline_payload,
        "eventTimeline": event_timeline_payload,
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
