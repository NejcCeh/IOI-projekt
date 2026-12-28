import unittest
import json
from pathlib import Path

import prepare_data


class MedalAndEditionTests(unittest.TestCase):
    def test_two_person_bobsleigh_is_team_medal(self):
        team_sizes = {
            (2014, "Winter", "GER", "Bobsleigh",
             "Bobsleigh Men's Two", "Gold", "Germany-1"): 2,
        }
        self.assertTrue(prepare_data.is_team_medal(
            team_sizes, 2014, "Winter", "GER", "Bobsleigh",
            "Bobsleigh Men's Two", "Gold", "Germany-1",
        ))

    def test_two_person_sailing_is_team_medal(self):
        team_sizes = {
            (2016, "Summer", "NZL", "Sailing",
             "Sailing Women's Two Person Dinghy", "Silver", "New Zealand"): 2,
        }
        self.assertTrue(prepare_data.is_team_medal(
            team_sizes, 2016, "Summer", "NZL", "Sailing",
            "Sailing Women's Two Person Dinghy", "Silver", "New Zealand",
        ))

    def test_individual_medal_uses_athlete_level_key(self):
        team_sizes = {
            (2016, "Summer", "USA", "Swimming",
             "Swimming Men's 100 metres Freestyle", "Gold", "United States"): 1,
        }
        self.assertFalse(prepare_data.is_team_medal(
            team_sizes, 2016, "Summer", "USA", "Swimming",
            "Swimming Men's 100 metres Freestyle", "Gold", "United States",
        ))

    def test_edition_id_keeps_year_and_season(self):
        self.assertEqual(prepare_data.edition_id(2016, "Summer"), "2016-summer")
        self.assertEqual(prepare_data.edition_id(2014, "Winter"), "2014-winter")

    def test_normalized_medal_values_use_positive_denominators(self):
        self.assertEqual(
            prepare_data.medals_per_million(10, 20_000_000),
            0.5,
        )
        self.assertEqual(
            prepare_data.medals_per_100_athletes(10, 500),
            2.0,
        )
        self.assertIsNone(prepare_data.medals_per_million(10, 0))
        self.assertIsNone(prepare_data.medals_per_100_athletes(10, 0))
        self.assertIsNone(prepare_data.gdp_per_capita(100, 0))

    def test_gdp_payload_reference_results_and_normalized_fields(self):
        output = Path(prepare_data.OUTPUT)
        text = output.read_text(encoding="utf-8")
        payload = json.loads(text.split("=", 1)[1].strip().rstrip(";"))
        edition = next(
            item for item in payload["editions"]
            if item["year"] == 2016 and item["season"] == "Summer"
        )
        usa = next(
            country for country in edition["countries"]
            if country["name"] == "USA"
        )
        self.assertEqual(
            (usa["gold"], usa["silver"], usa["bronze"], usa["total"]),
            (46, 37, 38, 121),
        )
        usa_gdp = next(
            point for point in edition["gdpPoints"]
            if point["name"] == "USA"
        )
        self.assertGreater(usa_gdp["gdp"], 0)
        self.assertGreater(usa_gdp["population"], 0)
        self.assertGreater(usa_gdp["gdpPerCapita"], 0)
        self.assertGreater(usa_gdp["medalsPerMillion"], 0)
        self.assertGreater(usa_gdp["medalsPer100Athletes"], 0)

    def test_event_timeline_contains_one_row_per_edition(self):
        output = Path(prepare_data.OUTPUT)
        text = output.read_text(encoding="utf-8")
        payload = json.loads(text.split("=", 1)[1].strip().rstrip(";"))
        for row in payload["eventTimeline"]:
            timeline = row["timeline"]
            edition_keys = {
                (item["year"], item["season"])
                for item in timeline
            }
            self.assertEqual(len(edition_keys), len(timeline))


if __name__ == "__main__":
    unittest.main()
