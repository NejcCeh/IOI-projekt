"""Joins GDP and population to the countries of each Games."""
from load import GDP_FILE, POPULATION_FILE, load_world_bank


def build_economy(results, noc_table):
    """One row per country and Games that has a GDP or a population value.

    Historical states have no ISO code, so they never get modern values.
    Nothing is estimated: a missing value stays missing.
    """
    iso3_by_noc = noc_table.set_index("noc")["iso3"]
    rows = results[["Year", "Season", "NOC"]].drop_duplicates()
    keys = list(zip(rows["NOC"].map(iso3_by_noc), rows["Year"]))

    gdp = load_world_bank(GDP_FILE)
    population = load_world_bank(POPULATION_FILE)
    rows["gdp"] = [gdp.get(key) for key in keys]
    rows["population"] = [population.get(key) for key in keys]
    return rows.dropna(subset=["gdp", "population"], how="all")
