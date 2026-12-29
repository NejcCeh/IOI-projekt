import json
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
CANDIDATE_OUTPUT = ROOT / "olympics-data.candidate.json"
MEDALS = ["Gold", "Silver", "Bronze"]
AMBIGUOUS_NOCS = {
    "ANZ", "BOH", "EUN", "FRG", "GDR", "SAA", "SCG", "TCH", "URS",
    "UAR", "WIF", "YUG", "YAR", "YMD", "RHO", "NBO", "NFL", "CRT",
    "IOA", "ROT", "UNK",
}
REGION_ALIASES = {
    "Antigua": "Antigua and Barbuda", "Bahamas": "Bahamas, The",
    "Boliva": "Bolivia", "Brunei": "Brunei Darussalam",
    "Cape Verde": "Cabo Verde", "Czech Republic": "Czechia",
    "Democratic Republic of the Congo": "Congo, Dem. Rep.",
    "Egypt": "Egypt, Arab Rep.", "Gambia": "Gambia, The",
    "Ivory Coast": "Cote d'Ivoire", "Kyrgyzstan": "Kyrgyz Republic",
    "Laos": "Lao PDR", "Macedonia": "North Macedonia",
    "Micronesia": "Micronesia, Fed. St. St.",
    "North Korea": "Korea, Dem. People's Rep.",
    "Republic of Congo": "Congo, Rep.", "Russia": "Russian Federation",
    "Saint Kitts": "St. Kitts and Nevis",
    "Saint Vincent": "St. Vincent and the Grenadines",
    "Slovakia": "Slovak Republic", "South Korea": "Korea, Rep.",
    "Swaziland": "Eswatini", "Syria": "Syrian Arab Republic",
    "Taiwan": "Taiwan, China", "Trinidad": "Trinidad and Tobago",
    "Turkey": "Turkiye", "UK": "United Kingdom", "USA": "United States",
    "Venezuela": "Venezuela, RB", "Yemen": "Yemen, Rep.",
    "Hong Kong": "Hong Kong SAR, China",
}


def normalize_name(value):
    return "".join(char.lower() for char in str(value) if char.isalnum())


def edition_id(year, season):
    return f"{int(year)}-{season.lower()}"


def read_noc_regions():
    noc = pd.read_csv(DATA_DIR / "noc_regions.csv", encoding="utf-8-sig")
    mapping = dict(zip(noc["NOC"], noc["region"]))
    mapping.update({
        "SGP": "Singapore", "SIN": "Singapore", "HKG": "Hong Kong",
        "MAL": "Malaysia", "MAS": "Malaysia",
        "ROT": "Refugee Olympic Team", "TUV": "Tuvalu", "UNK": "Unknown",
        "URS": "Soviet Union",
        "YUG": "Yugoslavia",
        "GDR": "East Germany",
        "FRG": "West Germany",
        "TCH": "Czechoslovakia",
        "BOH": "Bohemia",
        "EUN": "Unified Team",
        "SCG": "Serbia and Montenegro",
        "UAR": "United Arab Republic",
        "YAR": "North Yemen",
        "YMD": "South Yemen",
        "RHO": "Rhodesia",
        "WIF": "West Indies Federation",
        "ANZ": "Australasia",
        "SAA": "Saar",
        "NBO": "North Borneo",
        "NFL": "Newfoundland",
        "CRT": "Crete",
        "IOA": "Individual Olympic Athletes",
    })
    return mapping


def melt_world_bank(filename):
    data = pd.read_csv(DATA_DIR / filename, skiprows=4)
    years = [column for column in data.columns if str(column).isdigit()]
    table = data.melt(
        id_vars=["Country Name", "Country Code"],
        value_vars=years,
        var_name="year",
        value_name="value",
    )
    table["year"] = table["year"].astype(int)
    table["value"] = pd.to_numeric(table["value"], errors="coerce")
    return table.rename(columns={
        "Country Name": "country_name",
        "Country Code": "iso3",
    })


def read_economics():
    gdp = melt_world_bank("API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv")
    population = melt_world_bank("API_SP.POP.TOTL_DS2_en_csv_v2_66.csv")
    gdp = gdp.rename(columns={"value": "gdp"})
    population = population.rename(columns={"value": "population"})

    metadata = pd.read_csv(
        DATA_DIR / "Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv",
        encoding="latin1",
    )
    metadata.columns = [
        "iso3" if index == 0 else column
        for index, column in enumerate(metadata.columns)
    ]
    name_to_code = dict(zip(
        metadata["TableName"].map(normalize_name),
        metadata["iso3"],
    ))
    name_to_code.update({
        "curacao": "CUW",
        "cotedivoire": "CIV",
        "saotomeandprincipe": "STP",
        "turkiye": "TUR",
        "usa": "USA",
        "uk": "GBR",
    })
    return gdp, population, name_to_code


def deduplicate_medal_awards(medals):
    result_keys = [
        "edition_id", "year", "season", "country_id",
        "sport", "event", "medal", "team",
    ]
    team_sizes = (
        medals.groupby(result_keys, dropna=False)["athlete_id"]
        .nunique()
        .rename("team_size")
        .reset_index()
    )
    medal_awards = medals.merge(team_sizes, on=result_keys, how="left")
    medal_awards["award_key"] = np.where(
        medal_awards["team_size"] > 1,
        medal_awards["team"].astype(str),
        "athlete:" + medal_awards["athlete_id"].astype(str),
    )
    medal_awards = medal_awards.drop_duplicates(
        ["edition_id", "country_id", "sport", "event", "medal", "award_key"]
    )
    return medal_awards


def aggregate_medals(medal_awards, group_columns):
    table = (
        medal_awards.groupby(group_columns + ["medal"], dropna=False)
        .size()
        .unstack("medal", fill_value=0)
        .reindex(columns=MEDALS, fill_value=0)
        .reset_index()
    )
    table = table.rename(columns={"Gold": "gold", "Silver": "silver", "Bronze": "bronze"})
    table["medal_count"] = table[["gold", "silver", "bronze"]].sum(axis=1)
    return table


def validate(tables):
    keys = {
        "countryEditions": ["edition_id", "country_id"],
        "countrySports": ["edition_id", "country_id", "sport"],
        "editionStats": ["edition_id"],
        "sportEditions": ["edition_id", "sport"],
    }
    for name, table in tables.items():
        if table.duplicated(keys[name]).any():
            raise ValueError(f"Duplicate key in {name}")
        if not np.isfinite(table.select_dtypes(include="number").fillna(0).to_numpy()).all():
            raise ValueError(f"Invalid numeric value in {name}")

    country_editions = tables["countryEditions"]
    usa = country_editions[
        (country_editions["edition_id"] == "2016-summer") &
        (country_editions["country_id"] == "USA")
    ]
    norway = country_editions[
        (country_editions["edition_id"] == "2014-winter") &
        (country_editions["country_id"] == "NOR")
    ]
    if usa.empty or tuple(usa.iloc[0][["gold", "silver", "bronze", "medal_count"]]) != (46, 37, 38, 121):
        raise ValueError("2016 USA medal reference mismatch")
    if norway.empty or tuple(norway.iloc[0][["gold", "silver", "bronze", "medal_count"]]) != (11, 5, 10, 26):
        raise ValueError("2014 Norway medal reference mismatch")

    pop = country_editions["population"].gt(0)
    expected = country_editions.loc[pop, "medal_count"] * 1000000 / country_editions.loc[pop, "population"]
    if not np.allclose(expected, country_editions.loc[pop, "medals_per_million"]):
        raise ValueError("medals_per_million formula mismatch")
    athletes = country_editions["athlete_count"].gt(0)
    expected = country_editions.loc[athletes, "medal_count"] * 100 / country_editions.loc[athletes, "athlete_count"]
    if not np.allclose(expected, country_editions.loc[athletes, "medals_per_100_athletes"]):
        raise ValueError("medals_per_100_athletes formula mismatch")

    gdp_rows = country_editions[country_editions["gdp_per_capita"].notna()]
    expected_gdp = gdp_rows["gdp"] / gdp_rows["population"]
    if not np.allclose(expected_gdp, gdp_rows["gdp_per_capita"]):
        raise ValueError("gdp_per_capita formula mismatch")

    country_sports = tables["countrySports"]
    sport_editions = tables["sportEditions"]
    if (
        country_editions["medal_count"].sum()
        != country_sports["medal_count"].sum()
        or country_editions["medal_count"].sum()
        != sport_editions["medal_count"].sum()
    ):
        raise ValueError("Medal totals differ across country and sport tables")


def build_country_editions(athletes, medal_awards, gdp, population, name_to_code):
    country_editions = (
        athletes.groupby(
            ["edition_id", "country_id", "country_name", "year", "season"],
            as_index=False,
        )
        .agg(athlete_count=("athlete_id", "nunique"))
    )
    country_medals = aggregate_medals(
        medal_awards,
        ["edition_id", "country_id"],
    )
    country_editions = country_editions.merge(
        country_medals,
        on=["edition_id", "country_id"],
        how="left",
    )
    country_editions[["gold", "silver", "bronze", "medal_count"]] = (
        country_editions[["gold", "silver", "bronze", "medal_count"]]
        .fillna(0)
        .astype(int)
    )
    country_editions["iso3"] = (
        country_editions["country_name"]
        .map(lambda name: REGION_ALIASES.get(name, name))
        .map(normalize_name)
        .map(name_to_code)
    )
    country_editions["iso3"] = np.where(
        country_editions["country_id"].isin(AMBIGUOUS_NOCS),
        None,
        country_editions["iso3"],
    )
    country_editions = country_editions.merge(
        gdp[["iso3", "year", "gdp"]],
        on=["iso3", "year"],
        how="left",
    ).merge(
        population[["iso3", "year", "population"]],
        on=["iso3", "year"],
        how="left",
    )
    country_editions["gdp_per_capita"] = (
        country_editions["gdp"] / country_editions["population"]
    )
    country_editions["medals_per_million"] = (
        country_editions["medal_count"] * 1000000
        / country_editions["population"]
    )
    country_editions["medals_per_100_athletes"] = (
        country_editions["medal_count"] * 100
        / country_editions["athlete_count"]
    )
    country_editions["gdp_status"] = np.where(
        country_editions["country_id"].isin(AMBIGUOUS_NOCS),
        "excluded_historical",
        np.where(country_editions["gdp"].isna(), "missing", "available"),
    )
    country_editions["population_status"] = np.where(
        country_editions["country_id"].isin(AMBIGUOUS_NOCS),
        "excluded_historical",
        np.where(country_editions["population"].isna(), "missing", "available"),
    )
    country_editions["ambiguous_gdp"] = country_editions["country_id"].isin(
        AMBIGUOUS_NOCS
    )
    return country_editions


def build_country_sports(athletes, medal_awards, name_to_code):
    country_sports = (
        athletes.groupby(
            ["edition_id", "country_id", "country_name", "year", "season", "sport"],
            as_index=False,
        )
        .agg(athlete_count=("athlete_id", "nunique"))
    )
    country_sports["iso3"] = (
        country_sports["country_name"]
        .map(lambda name: REGION_ALIASES.get(name, name))
        .map(normalize_name)
        .map(name_to_code)
    )
    country_sports["iso3"] = np.where(
        country_sports["country_id"].isin(AMBIGUOUS_NOCS),
        None,
        country_sports["iso3"],
    )
    sport_medals = aggregate_medals(
        medal_awards,
        ["edition_id", "country_id", "sport"],
    )
    country_sports = country_sports.merge(
        sport_medals,
        on=["edition_id", "country_id", "sport"],
        how="left",
    )
    country_sports[["gold", "silver", "bronze", "medal_count"]] = (
        country_sports[["gold", "silver", "bronze", "medal_count"]]
        .fillna(0)
        .astype(int)
    )
    return country_sports


def build_edition_stats(athletes):
    rows = []
    for (edition_id_value, year, season), edition in athletes.groupby(
        ["edition_id", "year", "season"], sort=True
    ):
        unique = edition.drop_duplicates("athlete_id")
        ages = edition.dropna(subset=["age"]).drop_duplicates("athlete_id")
        age_bins = pd.cut(
            ages["age"],
            bins=[-1, 14, 19, 24, 29, 34, 39, 999],
            labels=[
                "age_under15", "age15_19", "age20_24", "age25_29",
                "age30_34", "age35_39", "age40_plus",
            ],
        ).value_counts().to_dict()
        rows.append({
            "edition_id": edition_id_value,
            "year": int(year),
            "season": season,
            "athlete_count": int(edition["athlete_id"].nunique()),
            "male_count": int(unique["sex"].eq("M").sum()),
            "female_count": int(unique["sex"].eq("F").sum()),
            "unknown_sex_count": int(unique["sex"].isin(["M", "F"]).eq(False).sum()),
            "age_known_count": int(ages["athlete_id"].nunique()),
            "age_conflict_count": int(
                edition.dropna(subset=["age"])
                .groupby("athlete_id")["age"].nunique().gt(1).sum()
            ),
            **{name: int(age_bins.get(name, 0)) for name in [
                "age_under15", "age15_19", "age20_24", "age25_29",
                "age30_34", "age35_39", "age40_plus",
            ]},
            "sport_count": int(edition["sport"].nunique()),
            "event_count": int(edition[["sport", "event"]].drop_duplicates().shape[0]),
            "noc_count": int(edition["country_id"].nunique()),
        })
    return pd.DataFrame(rows)


def build_sport_editions(athletes, medal_awards):
    sport_editions = (
        athletes.groupby(["edition_id", "year", "season", "sport"], as_index=False)
        .agg(athlete_count=("athlete_id", "nunique"), event_count=("event", "nunique"))
    )
    sport_medals = aggregate_medals(
        medal_awards,
        ["edition_id", "sport"],
    )
    sport_editions = sport_editions.merge(
        sport_medals,
        on=["edition_id", "sport"],
        how="left",
    )
    sport_editions[["gold", "silver", "bronze", "medal_count"]] = (
        sport_editions[["gold", "silver", "bronze", "medal_count"]]
        .fillna(0)
        .astype(int)
    )
    return sport_editions


def main():
    start = perf_counter()
    noc_regions = read_noc_regions()
    gdp, population, name_to_code = read_economics()
    athletes = pd.read_csv(DATA_DIR / "athlete_events.csv", encoding="utf-8-sig")
    exact_duplicates = athletes.duplicated().sum()
    athletes = athletes.drop_duplicates().rename(columns={
        "ID": "athlete_id", "Year": "year", "Season": "season",
        "NOC": "country_id", "Team": "team", "Sport": "sport",
        "Event": "event", "Medal": "medal", "Age": "age", "Sex": "sex",
    })
    athletes["edition_id"] = (
        athletes["year"].astype(str) + "-" + athletes["season"].str.lower()
    )
    athletes["country_name"] = athletes["country_id"].map(noc_regions).fillna(
        athletes["country_id"]
    )
    medals = athletes[athletes["medal"].isin(MEDALS)].copy()
    medal_awards = deduplicate_medal_awards(medals)
    country_editions = build_country_editions(
        athletes, medal_awards, gdp, population, name_to_code
    )
    country_sports = build_country_sports(
        athletes, medal_awards, name_to_code
    )
    edition_stats = build_edition_stats(athletes)
    sport_editions = build_sport_editions(athletes, medal_awards)

    tables = {
        "countryEditions": country_editions,
        "countrySports": country_sports,
        "editionStats": edition_stats,
        "sportEditions": sport_editions,
    }
    validate(tables)
    payload = {}
    for name, table in tables.items():
        rows = []
        for record in table.to_dict(orient="records"):
            clean_record = {}
            for key, value in record.items():
                if isinstance(value, (float, np.floating)):
                    clean_record[key] = float(value) if np.isfinite(value) else None
                elif isinstance(value, (np.integer,)):
                    clean_record[key] = int(value)
                else:
                    clean_record[key] = None if pd.isna(value) else value
            rows.append(clean_record)
        payload[name] = rows

    CANDIDATE_OUTPUT.write_text(
        json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")),
        encoding="utf-8",
    )
    elapsed = perf_counter() - start
    print(f"Exact duplicate athlete-event rows removed: {exact_duplicates:,}")
    print(f"Prepared in {elapsed:.3f} seconds")
    for name, table in tables.items():
        print(f"{name}: {len(table):,} rows x {len(table.columns)} columns")
    print(f"Output: {CANDIDATE_OUTPUT.name} ({CANDIDATE_OUTPUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
