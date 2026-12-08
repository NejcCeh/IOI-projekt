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
        mapping = {row["NOC"]: row["region"] for row in csv.DictReader(file)}
    mapping.update({
        "SGP": "Singapore",
        "SIN": "Singapore",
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
        "countryAthletes": defaultdict(set),
        "sportAthletes": defaultdict(set),
        "eventAthletes": defaultdict(set),
        "sportEvents": defaultdict(set),
        "sportCountryAwards": defaultdict(Counter),
        "sportCountryAthletes": defaultdict(set),
        "eventCountryAwards": defaultdict(Counter),
        "eventCountryAthletes": defaultdict(set),
        "teamSizes": defaultdict(set),
        "teamMedalKeys": set(),
        "teamEventKeys": set(),
    }


TEAM_EVENT_PART = re.compile(
    r"(team|relay|double|pair|pairs|four|eights|basketball|football|hockey|"
    r"volleyball|water polo|rugby|tug-of-war|polo|baseball|softball|handball|"
    r"cricket|lacrosse|"
    r"synchronized|team pursuit|medley relay)",
    re.I,
)

AMBIGUOUS_GDP_NOCS = {
    "ANZ", "BOH", "EUN", "FRG", "GDR", "SAA", "SCG", "TCH", "URS",
    "UAR", "WIF", "YUG", "YAR", "YMD", "RHO", "NBO", "NFL", "CRT",
    "MAL", "HKG", "MAS",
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
            region = noc_regions.get(row["NOC"], row["NOC"])
            edition["countryAthletes"][region].add(athlete_id)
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
                team_event = bool(TEAM_EVENT_PART.search(row["Event"]) or TEAM_EVENT_PART.search(row["Sport"]))
                if team_event:
                    edition["teamMedalKeys"].add(
                        (row["NOC"], region, row["Sport"], row["Event"], medal, row["Team"])
                    )
                else:
                    edition["teamMedalKeys"].add(
                        (row["NOC"], region, row["Sport"], row["Event"], medal, "athlete:" + athlete_id)
                    )
                edition["sportCountryAwards"][(row["Sport"], region)][medal] += 1
                edition["eventCountryAwards"][(row["Sport"], row["Event"], region)][medal] += 1

    country_timeline = defaultdict(lambda: defaultdict(lambda: {
        "editions": 0,
        "gold": 0,
        "silver": 0,
        "bronze": 0,
        "athletes": set(),
    }))
    sport_timeline = defaultdict(list)
    event_timeline = defaultdict(list)
    country_names = set()

    prepared_editions = []
    for (year, season), edition in sorted(editions.items()):
        awards_by_country = defaultdict(Counter)
        awards_by_sport = Counter()
        sport_awards_by_country = defaultdict(Counter)
        event_awards_by_country = defaultdict(Counter)
        team_keys_seen = set()
        for noc, region, sport, event, medal, award_key in edition["teamMedalKeys"]:
            key = (noc, sport, event, medal, award_key)
            if key in team_keys_seen:
                continue
            team_keys_seen.add(key)
            awards_by_country[region][medal] += 1
            awards_by_sport[sport] += 1
            sport_awards_by_country[(sport, region)][medal] += 1
            event_awards_by_country[(sport, event, region)][medal] += 1
            edition["awards"].add((noc, region, sport, event, medal))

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
        for name, athletes in edition["countryAthletes"].items():
            country_names.add(name)
            country_timeline[name][(year, season)]["editions"] += 1
            country_timeline[name][(year, season)]["athletes"].update(athletes)
            medal_counts = awards_by_country[name]
            country_timeline[name][(year, season)]["gold"] += medal_counts["Gold"]
            country_timeline[name][(year, season)]["silver"] += medal_counts["Silver"]
            country_timeline[name][(year, season)]["bronze"] += medal_counts["Bronze"]
        countries.sort(key=lambda item: (-item["total"], item["name"]))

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
                participation = (sport, country) in edition["sportCountryAthletes"]
                counts = sport_awards_by_country.get((sport, country), Counter())
                total = sum(counts.values())
                if participation:
                    country_states[country] = {
                        "participated": True,
                        "total": total,
                        "gold": counts["Gold"],
                        "silver": counts["Silver"],
                        "bronze": counts["Bronze"],
                        "athletes": len(edition["sportCountryAthletes"].get((sport, country), set())),
                    }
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

        event_rows = []
        for sport, event in sorted(edition["events"]):
            athlete_count = len(edition["eventAthletes"][(sport, event)])
            medals = sum(
                sum(sport_awards.values())
                for (s, e, _), sport_awards in event_awards_by_country.items()
                if s == sport and e == event
            )
            country_states = {}
            for country in edition["countryAthletes"]:
                counts = event_awards_by_country.get((sport, event, country), Counter())
                participated = (sport, event, country) in edition["eventCountryAthletes"]
                total = sum(counts.values())
                if participated:
                    country_states[country] = {
                        "participated": True,
                        "total": total,
                        "gold": counts["Gold"],
                        "silver": counts["Silver"],
                        "bronze": counts["Bronze"],
                        "athletes": len(edition["eventCountryAthletes"].get((sport, event, country), set())),
                    }
            event_rows.append({
                "sport": sport,
                "name": event,
                "athletes": athlete_count,
                "medals": medals,
                "countries": country_states,
            })
            event_timeline[(sport, event)].append({
                "year": year,
                "season": season,
                "athletes": athlete_count,
                "medals": medals,
            })

        gdp_points = []
        gdp_eligible_nocs = []
        for noc in edition["nocs"]:
            if noc not in AMBIGUOUS_GDP_NOCS:
                gdp_eligible_nocs.append(noc)
        gdp_valid_count = 0
        gdp_participants = 0
        gdp_excluded_count = 0
        participating_country_count = len(edition["countryAthletes"])
        for noc, country_name in ((noc, noc_regions.get(noc, noc)) for noc in edition["nocs"]):
            if noc in AMBIGUOUS_GDP_NOCS:
                gdp_excluded_count += 1
                continue
            gdp_country = country_for_region(country_name)
            gdp = gdp_values.get(gdp_country, {}).get(year) if gdp_country else None
            if gdp is not None:
                medal_counts = awards_by_country[country_name]
                gdp_points.append(
                    {
                        "noc": noc,
                        "name": country_name,
                        "gdp": gdp,
                        "gold": medal_counts["Gold"],
                        "silver": medal_counts["Silver"],
                        "bronze": medal_counts["Bronze"],
                        "medals": sum(medal_counts.values()),
                        "athletes": len(next(
                            (athletes for name, athletes in edition["countryAthletes"].items()
                             if name == country_name),
                            set(),
                        )),
                    }
                )
                gdp_valid_count += 1
                gdp_participants += len(next(
                    (athletes for name, athletes in edition["countryAthletes"].items()
                     if name == country_name),
                    set(),
                ))
            else:
                gdp_excluded_count += 1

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
                "events": events,
                "sportMatrix": sport_rows,
                "eventMatrix": event_rows,
                "gdpPoints": gdp_points,
                "gdpMeta": {
                    "validCountries": gdp_valid_count,
                    "participatingCountries": participating_country_count,
                    "excludedCountries": gdp_excluded_count,
                },
            }
        )

    country_timeline_payload = {}
    for country in sorted(country_names):
        timeline = []
        for (year, season), values in sorted(country_timeline[country].items()):
            timeline.append({
                "year": year,
                "season": season,
                "participants": len(values["athletes"]),
                "gold": values["gold"],
                "silver": values["silver"],
                "bronze": values["bronze"],
                "total": values["gold"] + values["silver"] + values["bronze"],
            })
        country_timeline_payload[country] = timeline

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
