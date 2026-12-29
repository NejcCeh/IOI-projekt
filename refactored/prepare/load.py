"""Reads the raw CSV files and applies our corrections and data rules."""
from pathlib import Path

import pandas as pd

PROJECT = Path(__file__).resolve().parents[2]
RAW = PROJECT / "data"
TABLES = PROJECT / "refactored" / "data"

GDP_FILE = "API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv"
POPULATION_FILE = "API_SP.POP.TOTL_DS2_en_csv_v2_66.csv"

# The same country under an older code. Historical states are NOT listed here:
# they stay separate, as they competed.
RENAMED_NOCS = {"MAL": "MAS", "SIN": "SGP"}


def load_table(name):
    """Read one of our hand-checked tables. Empty cells stay empty text."""
    return pd.read_csv(TABLES / name, keep_default_na=False)


def load_results():
    """One row per athlete and event, corrected and limited to our scope."""
    results = pd.read_csv(RAW / "athlete_events.csv").drop_duplicates()
    missing = pd.read_csv(TABLES / "missing_results.csv").drop(columns="Source")
    results = pd.concat([results, missing], ignore_index=True)
    results["NOC"] = results["NOC"].replace(RENAMED_NOCS)
    results = fix_names(results)
    return keep_scope(results)


def fix_names(results):
    """The raw file lost all letters such as č and ø; restore the ones we checked."""
    fixes = load_table("name_fixes.csv").set_index("ID")["Name"]
    results["Name"] = results["ID"].map(fixes).fillna(results["Name"])
    return results


def keep_scope(results):
    """Drop the 1906 Games and Art Competitions (decision 2 in PLAN.md)."""
    in_scope = (results["Year"] != 1906) & (results["Sport"] != "Art Competitions")
    return results[in_scope].copy()


def load_world_bank(filename):
    """Return one value per (country code, year); missing values are dropped."""
    table = pd.read_csv(RAW / filename, skiprows=4).set_index("Country Code")
    years = [column for column in table.columns if column.isdigit()]
    values = table[years].stack().dropna()
    values.index = [(code, int(year)) for code, year in values.index]
    return values.to_dict()
