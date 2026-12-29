"""The only place where medals are counted from raw results."""
import pandas as pd

from load import load_table

GAMES = ["Year", "Season"]
MEDAL_KEYS = GAMES + ["NOC", "Sport", "Medal"]


def find_team_events(medal_rows):
    """An event is a team event if most of its medals went to several athletes.

    Looking at the whole history of the event keeps ties apart from teams:
    two tied swimmers from one country do not make the 100 m freestyle a team event.
    """
    result_keys = GAMES + ["NOC", "Event", "Medal", "Team"]
    team_sizes = medal_rows.groupby(result_keys)["ID"].nunique().reset_index(name="size")
    team_share = (team_sizes["size"] > 1).groupby(team_sizes["Event"]).mean()
    return set(team_share[team_share > 0.5].index)


def matches_exception(rows, rule):
    """True for rows whose Games and event have this rule in event_exceptions.csv."""
    exceptions = load_table("event_exceptions.csv")
    exceptions = exceptions[exceptions["Rule"] == rule]
    wanted = set(zip(exceptions["Year"], exceptions["Season"], exceptions["Event"]))
    keys = zip(rows["Year"], rows["Season"], rows["Event"])
    return pd.Series([key in wanted for key in keys], index=rows.index)


def add_winner(medal_rows):
    """Name who received each medal: the athlete, the team, or the country."""
    rows = medal_rows.copy()
    is_team = rows["Event"].isin(find_team_events(rows)) | matches_exception(rows, "team")
    rows["winner"] = rows["Team"].where(is_team, rows["ID"].astype(str))
    one_per_country = matches_exception(rows, "one per country")
    rows.loc[one_per_country, "winner"] = rows["NOC"]
    return rows


def count_medals(results):
    """Medals per Games, country, sport and medal type. A team medal counts once."""
    rows = add_winner(results[results["Medal"].notna()])
    awards = rows.drop_duplicates(MEDAL_KEYS + ["Event", "winner"])
    return awards.groupby(MEDAL_KEYS).size().reset_index(name="count")


def count_athlete_medals(results):
    """The same per athlete. Here every team member gets the medal."""
    awards = results[results["Medal"].notna()].drop_duplicates(
        MEDAL_KEYS + ["Event", "ID"]
    )
    return awards.groupby(MEDAL_KEYS + ["ID"]).size().reset_index(name="count")
