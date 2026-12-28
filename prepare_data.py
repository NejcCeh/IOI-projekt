import csv
import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
OUTPUT = ROOT / "olympics-data.js"
MEDALS = ["Gold", "Silver", "Bronze"]
AGE_GROUPS = [
    ("<15", 0, 15),
    ("15–19", 15, 20),
    ("20–24", 20, 25),
    ("25–29", 25, 30),
    ("30–34", 30, 35),
    ("35–39", 35, 40),
    ("40+", 40, 1000),
]

AMBIGUOUS_GDP_NOCS = {
    "ANZ", "BOH", "EUN", "FRG", "GDR", "SAA", "SCG", "TCH", "URS",
    "UAR", "WIF", "YUG", "YAR", "YMD", "RHO", "NBO", "NFL", "CRT",
    "IOA", "ROT", "UNK",
}

COUNTRY_ALIASES = {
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


def normalize_name(value):
    return "".join(char.lower() for char in str(value) if char.isalnum())


def read_noc_regions():
    mapping = pd.read_csv(
        DATA_DIR / "noc_regions.csv", encoding="utf-8-sig"
    ).set_index("NOC")["region"].fillna("").to_dict()
    mapping.update({
        "SGP": "Singapore", "SIN": "Singapore",
        "HKG": "Hong Kong", "MAL": "Malaysia", "MAS": "Malaysia",
    })
    return mapping


def read_world_bank(filename):
    data = pd.read_csv(DATA_DIR / filename, skiprows=4)
    year_columns = [column for column in data.columns if str(column).isdigit()]
    values = data[["Country Name"] + year_columns].set_index("Country Name")
    values.columns = values.columns.astype(int)
    values = values.apply(pd.to_numeric, errors="coerce")
    return values


def read_gdp():
    gdp = read_world_bank("API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv")
    country_lookup = {
        normalize_name(name): name
        for name in gdp.index
    }

    def country_for_region(region):
        country = COUNTRY_ALIASES.get(region, region)
        return country_lookup.get(normalize_name(country))

    metadata = pd.read_csv(
        DATA_DIR / "Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv",
        encoding="utf-8-sig",
    )
    country_codes = {
        normalize_name(row["TableName"]): row["Country Code"]
        for _, row in metadata.dropna(subset=["TableName", "Country Code"]).iterrows()
    }
    return country_for_region, gdp, country_codes


def edition_id(year, season):
    return f"{year}-{season.lower()}"


def medals_per_million(medals, population):
    return medals / population * 1000000 if population and population > 0 else None


def medals_per_100_athletes(medals, athletes):
    return medals / athletes * 100 if athletes and athletes > 0 else None


def gdp_per_capita(gdp, population):
    return gdp / population if gdp is not None and population and population > 0 else None


def is_team_medal(team_sizes, year, season, noc, sport, event, medal, team):
    return team_sizes.get((year, season, noc, sport, event, medal, team), 1) > 1


def age_group(age):
    if pd.isna(age):
        return None
    age = int(age)
    for index, (_, lower, upper) in enumerate(AGE_GROUPS):
        if lower <= age < upper:
            return index
    return None


def main():
    noc_regions = read_noc_regions()
    country_for_region, gdp, country_codes = read_gdp()
    population = read_world_bank(
        "API_SP.POP.TOTL_DS2_en_csv_v2_66.csv"
    )

    data = pd.read_csv(DATA_DIR / "athlete_events.csv", encoding="utf-8-sig")
    data["Region"] = data["NOC"].map(noc_regions).fillna(data["NOC"])
    data["AgeGroup"] = data["Age"].apply(
        lambda value: age_group(value) if str(value) not in ("", "NA") else None
    )

    medal_rows = data[data["Medal"].isin(MEDALS)].copy()
    team_keys = ["Year", "Season", "NOC", "Sport", "Event", "Medal", "Team"]
    team_sizes_frame = (
        medal_rows.groupby(team_keys, dropna=False)["ID"]
        .nunique()
        .rename("TeamSize")
        .reset_index()
    )
    medal_rows = medal_rows.merge(team_sizes_frame, on=team_keys, how="left")
    medal_rows["AwardKey"] = medal_rows.apply(
        lambda row: row["Team"] if row["TeamSize"] > 1
        else "athlete:" + str(row["ID"]),
        axis=1,
    )
    medal_awards = medal_rows[
        ["Year", "Season", "NOC", "Region", "Sport", "Event", "Medal", "AwardKey"]
    ].drop_duplicates()

    country_timeline = {}
    sport_timeline = {}
    event_timeline = {}
    prepared_editions = []

    edition_frames = dict(tuple(data.groupby(["Year", "Season"], sort=False)))
    award_frames = dict(tuple(medal_awards.groupby(["Year", "Season"], sort=False)))
    for (year, season), edition in sorted(
        edition_frames.items(),
        key=lambda item: (item[0][0], item[0][1]),
    ):
        awards = award_frames.get((year, season), medal_awards.iloc[0:0])

        participants = set(edition["ID"].dropna())
        men = set(edition.loc[edition["Sex"] == "M", "ID"].dropna())
        women = set(edition.loc[edition["Sex"] == "F", "ID"].dropna())

        age_groups = [0] * len(AGE_GROUPS)
        for index, count in edition["AgeGroup"].dropna().value_counts().items():
            age_groups[int(index)] = int(count)

        country_awards = (
            awards.groupby(["Region", "Medal"])
            .size()
            .unstack(fill_value=0)
            .reindex(columns=MEDALS, fill_value=0)
        )
        country_awards_dict = {
            region: {
                medal: int(values[medal])
                for medal in MEDALS
            }
            for region, values in country_awards.to_dict("index").items()
        }
        country_participants = edition.groupby("Region")["ID"].apply(
            lambda ids: set(ids.dropna())
        )
        countries = [
            {
                "name": region,
                "gold": country_awards_dict.get(region, {}).get("Gold", 0),
                "silver": country_awards_dict.get(region, {}).get("Silver", 0),
                "bronze": country_awards_dict.get(region, {}).get("Bronze", 0),
                "total": sum(country_awards_dict.get(region, {}).values()),
            }
            for region in country_awards.index
        ] if len(country_awards) else []
        countries.sort(key=lambda row: (-row["total"], row["name"]))

        for region, ids in country_participants.items():
            by_year = country_timeline.setdefault(region, {})
            counts = country_awards_dict.get(region, {})
            row = by_year.setdefault((year, season), {
                "participants": set(),
                "gold": 0, "silver": 0, "bronze": 0,
            })
            row["participants"].update(ids)
            row["gold"] += counts.get("Gold", 0)
            row["silver"] += counts.get("Silver", 0)
            row["bronze"] += counts.get("Bronze", 0)

        sport_awards = (
            awards.groupby(["Sport", "Medal"]).size()
            .unstack(fill_value=0)
            .reindex(columns=MEDALS, fill_value=0)
        )
        sport_totals = sport_awards.sum(axis=1).to_dict()
        sports = [
            {
                "name": sport,
                "total": int(sport_totals[sport]),
                "athletes": int(edition.loc[edition["Sport"] == sport, "ID"].nunique()),
                "events": int(edition.loc[edition["Sport"] == sport, "Event"].nunique()),
            }
            for sport in sorted(edition["Sport"].unique())
        ]
        sports.sort(key=lambda row: (-row["total"], row["name"]))

        events = []
        event_awards = (
            awards.groupby(["Sport", "Event", "Medal"]).size()
            .unstack(fill_value=0)
            .reindex(columns=MEDALS, fill_value=0)
        )
        event_awards_dict = {
            key: sum(values.values())
            for key, values in event_awards.to_dict("index").items()
        }
        event_country_participants = edition.groupby(
            ["Sport", "Event", "Region"]
        )["ID"].nunique()
        event_country_awards = (
            awards.groupby(["Sport", "Event", "Region", "Medal"]).size()
            .unstack(fill_value=0)
            .reindex(columns=MEDALS, fill_value=0)
        )
        event_country_awards_dict = {
            key: {
                medal: int(values[medal])
                for medal in MEDALS
            }
            for key, values in event_country_awards.to_dict("index").items()
        }
        event_country_states = {}
        for (sport, event, region), athlete_count in event_country_participants.items():
            counts = event_country_awards_dict.get((sport, event, region), {})
            event_country_states.setdefault((sport, event), {})[region] = [
                int(athlete_count),
                counts.get("Gold", 0),
                counts.get("Silver", 0),
                counts.get("Bronze", 0),
            ]
        for (sport, event), event_data in edition.groupby(["Sport", "Event"], sort=True):
            medal_counts = event_awards_dict.get((sport, event), 0)
            events.append({
                "sport": sport,
                "name": event,
                "athletes": int(event_data["ID"].nunique()),
                "medals": int(medal_counts),
                "countries": event_country_states.get((sport, event), {}),
            })

        sport_rows = []
        sport_country_participants = edition.groupby(["Sport", "Region"])["ID"].nunique()
        sport_country_awards = (
            awards.groupby(["Sport", "Region", "Medal"]).size()
            .unstack(fill_value=0)
            .reindex(columns=MEDALS, fill_value=0)
        )
        sport_country_awards_dict = {
            key: {
                medal: int(values[medal])
                for medal in MEDALS
            }
            for key, values in sport_country_awards.to_dict("index").items()
        }
        sport_country_states = {}
        for (sport, region), athlete_count in sport_country_participants.items():
            counts = sport_country_awards_dict.get((sport, region), {})
            sport_country_states.setdefault(sport, {})[region] = [
                int(athlete_count),
                counts.get("Gold", 0),
                counts.get("Silver", 0),
                counts.get("Bronze", 0),
            ]
        for sport in sorted(edition["Sport"].unique()):
            sport_data = edition[edition["Sport"] == sport]
            sport_rows.append({
                "name": sport,
                "athletes": int(sport_data["ID"].nunique()),
                "medals": int(sport_totals.get(sport, 0)),
                "events": int(sport_data["Event"].nunique()),
                "countries": sport_country_states.get(sport, {}),
            })
            sport_timeline.setdefault(sport, []).append({
                "year": year, "season": season,
                "athletes": int(sport_data["ID"].nunique()),
                "medals": int(sport_totals.get(sport, 0)),
                "events": int(sport_data["Event"].nunique()),
            })

        for (sport, event), event_data in edition.groupby(["Sport", "Event"], sort=True):
            medal_counts = event_awards_dict.get((sport, event), 0)
            event_timeline.setdefault((sport, event), []).append({
                "year": year, "season": season,
                "athletes": int(event_data["ID"].nunique()),
                "medals": int(medal_counts),
            })

        gdp_points = []
        participating_country_count = len(country_participants)
        gdp_valid_count = gdp_excluded_count = gdp_missing_count = 0
        population_valid_count = gdp_per_capita_valid_count = 0
        for region, athletes in country_participants.items():
            region_nocs = set(edition.loc[edition["Region"] == region, "NOC"])
            if region_nocs and region_nocs.issubset(AMBIGUOUS_GDP_NOCS):
                gdp_excluded_count += 1
                continue
            gdp_country = country_for_region(region)
            gdp_value = gdp.at[gdp_country, year] if gdp_country in gdp.index and year in gdp.columns and pd.notna(gdp.at[gdp_country, year]) else None
            if gdp_value is None:
                gdp_missing_count += 1
                continue
            population_value = population.at[gdp_country, year] if gdp_country in population.index and year in population.columns and pd.notna(population.at[gdp_country, year]) else None
            if population_value is not None and population_value > 0:
                population_valid_count += 1
            counts = country_awards_dict.get(region, {})
            medal_total = sum(counts.values())
            athlete_count = len(athletes)
            gdp_per_capita_value = gdp_per_capita(gdp_value, population_value)
            if gdp_per_capita_value is not None:
                gdp_per_capita_valid_count += 1
            gdp_points.append({
                "noc": ",".join(sorted(region_nocs)),
                "name": region,
                "iso3": country_codes.get(normalize_name(gdp_country)),
                "gdp": float(gdp_value),
                "gdpPerCapita": gdp_per_capita_value,
                "population": population_value,
                "gold": int(counts.get("Gold", 0)),
                "silver": int(counts.get("Silver", 0)),
                "bronze": int(counts.get("Bronze", 0)),
                "medals": medal_total,
                "athletes": athlete_count,
                "medalsPerMillion": medals_per_million(medal_total, population_value),
                "medalsPer100Athletes": medals_per_100_athletes(medal_total, athlete_count),
            })
            gdp_valid_count += 1

        prepared_editions.append({
            "editionId": edition_id(year, season),
            "year": year,
            "season": season,
            "participants": len(participants),
            "men": len(men),
            "women": len(women),
            "ageGroups": age_groups,
            "ageEntries": int(edition["AgeGroup"].notna().sum()),
            "sportsCount": int(edition["Sport"].nunique()),
            "eventsCount": int(edition[["Sport", "Event"]].drop_duplicates().shape[0]),
            "nocsCount": int(edition["NOC"].nunique()),
            "medalistEntries": int(edition["Medal"].isin(MEDALS).sum()),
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
    for region in sorted(country_timeline):
        country_timeline_payload[region] = []
        for (year, season), values in sorted(country_timeline[region].items()):
            country_timeline_payload[region].append({
                "year": year,
                "season": season,
                "editionId": edition_id(year, season),
                "participants": len(values["participants"]),
                "gold": values["gold"],
                "silver": values["silver"],
                "bronze": values["bronze"],
                "total": values["gold"] + values["silver"] + values["bronze"],
            })

    payload = {
        "source": {
            "athleteRows": len(data),
            "distinctAthletes": int(data["ID"].nunique()),
            "firstYear": int(data["Year"].min()),
            "lastYear": int(data["Year"].max()),
            "editionCount": len(prepared_editions),
            "sportCount": int(data["Sport"].nunique()),
            "nocCount": len(noc_regions),
            "gdpIndicator": "GDP (current US$)",
            "populationIndicator": "Population, total (SP.POP.TOTL)",
        },
        "ageGroups": [label for label, _, _ in AGE_GROUPS],
        "editions": prepared_editions,
        "countryTimeline": country_timeline_payload,
        "sportTimeline": sport_timeline,
        "eventTimeline": [
            {"sport": sport, "name": event, "timeline": timeline}
            for (sport, event), timeline in sorted(event_timeline.items())
        ],
    }
    OUTPUT.write_text(
        "window.OLYMPICS_DATA = "
        + json.dumps(payload, ensure_ascii=True, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(
        f"Prepared {len(prepared_editions)} editions and {len(data):,} athlete-event rows "
        f"into {OUTPUT.name} ({OUTPUT.stat().st_size:,} bytes)."
    )


if __name__ == "__main__":
    main()
