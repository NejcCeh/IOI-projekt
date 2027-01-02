// All calculations in the browser. Nothing is drawn here.
(function () {
  const { FIRST_YEAR, LAST_YEAR } = App;

  const ONE_MILLION = 1_000_000;
  const MIN_TREND_POINTS = 3;
  // The label of every age group and its youngest age.
  const AGE_GROUPS = [
    { start: 0, label: "do 14" },
    { start: 15, label: "15–19" },
    { start: 20, label: "20–24" },
    { start: 25, label: "25–29" },
    { start: 30, label: "30–34" },
    { start: 35, label: "35–39" },
    { start: 40, label: "40 in več" },
  ];

  function sum(numbers) {
    return numbers.reduce((total, number) => total + number, 0);
  }

  function average(numbers) {
    return numbers.length === 0 ? null : sum(numbers) / numbers.length;
  }

  function isGamesSelected(games, selection) {
    const isInPeriod = games.year >= selection.fromYear && games.year <= selection.toYear;
    const isInSeason = selection.season === null || games.season === selection.season;
    return isInPeriod && isInSeason;
  }

  // The rows of a table that belong to the selected period and season.
  // In the tables, "games" is a position in data.games. We call it gamesIndex.
  function selectRows(data, table, selection) {
    const isSelected = data.games.map((games) => isGamesSelected(games, selection));
    const rows = [];
    table.games.forEach((gamesIndex, row) => {
      if (isSelected[gamesIndex]) {
        rows.push(row);
      }
    });
    return rows;
  }

  function isSportSelected(table, row, selection) {
    return selection.sport === null || table.sport[row] === selection.sport;
  }

  function isCountrySelected(table, row, selection) {
    const { countries } = selection;
    return countries.length === 0 || countries.includes(table.country[row]);
  }

  // Was the selected sport held at any of the selected Games? Judo never was in winter.
  function isSportHeld({ games, participants }, selection) {
    return participants.games.some((gamesIndex, row) => (
      isSportSelected(participants, row, selection) && isGamesSelected(games[gamesIndex], selection)
    ));
  }

  // Identifies one country at one Games.
  function countryKey(table, row) {
    return `${table.country[row]}/${table.games[row]}`;
  }

  // Identifies one sport at one Games.
  function sportKey(table, row) {
    return `${table.sport[row]}/${table.games[row]}`;
  }

  // Selected countries are not filtered here: most charts only highlight them.
  // The table is "medals" or "athleteMedals".
  function selectMedalRows(data, table, selection) {
    return selectRows(data, table, selection).filter((row) => {
      const isMedal = selection.medal === null || table.type[row] === selection.medal;
      return isMedal && isSportSelected(table, row, selection);
    });
  }

  // [gold, silver, bronze] for every key, for example for every country and Games.
  function countMedals(table, rows, readKey) {
    const counts = new Map();
    for (const row of rows) {
      const key = readKey(table, row);
      const count = counts.get(key) ?? [0, 0, 0];
      count[table.type[row]] += table.count[row];
      counts.set(key, count);
    }
    return counts;
  }

  // One record for every country at every selected Games it took part in. Countries
  // that only took part are included, because "economy" has a row for them too. If the
  // sport was not held, the list is empty: 0 medals would be misleading.
  function listParticipations(data, selection) {
    if (!isSportHeld(data, selection)) {
      return [];
    }
    const { economy, medals } = data;
    const medalCounts = countMedals(medals, selectMedalRows(data, medals, selection), countryKey);
    return selectRows(data, economy, selection).map((row) => {
      const key = countryKey(economy, row);
      const population = economy.population[row];
      return {
        key,
        country: economy.country[row],
        gamesIndex: economy.games[row],
        medals: medalCounts.get(key) ?? [0, 0, 0],
        population,
        gdpPerCapita: gdpPerCapita(economy.gdp[row], population),
      };
    });
  }

  function gdpPerCapita(gdp, population) {
    if (gdp === null || population === null) {
      return null;
    }
    return gdp / population;
  }

  // Works for all entries with "medals": participations and whole countries.
  function addUpMedals(entries) {
    return [0, 1, 2].map((type) => sum(entries.map((entry) => entry.medals[type])));
  }

  // Medals and average population come from the same Games: those with a population.
  function medalsPerMillion(participations) {
    const known = participations.filter((entry) => entry.population !== null);
    if (known.length === 0) {
      return null;
    }
    const averagePopulation = average(known.map((entry) => entry.population));
    return (sum(addUpMedals(known)) / averagePopulation) * ONE_MILLION;
  }

  // One summary for every country that took part. Map.groupBy puts all records with the
  // same key into one list; it needs a browser from 2024 or newer.
  function summarizeCountries(data, selection) {
    const groups = Map.groupBy(listParticipations(data, selection), (entry) => entry.country);
    return [...groups].map(([country, participations]) => {
      const medals = addUpMedals(participations);
      return {
        country,
        medals,
        total: sum(medals),
        medalsPerMillion: medalsPerMillion(participations),
        gamesCount: participations.length,
        gamesWithPopulation: participations.filter((entry) => entry.population !== null).length,
      };
    });
  }

  // Most medals first. The same number of medals gives the same rank; the one with
  // more gold medals is only listed first.
  function rankByMedals(entries) {
    const sorted = [...entries].sort((first, second) => {
      if (first.total !== second.total) {
        return second.total - first.total;
      }
      return second.medals[0] - first.medals[0];
    });
    let rank = 1;
    return sorted.map((entry, position) => {
      if (position > 0 && entry.total < sorted[position - 1].total) {
        rank = position + 1;
      }
      return { ...entry, rank };
    });
  }

  function rankCountries(data, selection) {
    return rankByMedals(summarizeCountries(data, selection));
  }

  function rankContinents(data, selection) {
    const continentOf = (summary) => data.countries[summary.country].continent;
    // Special teams, such as the refugees, belong to no continent.
    const summaries = summarizeCountries(data, selection)
      .filter((summary) => continentOf(summary) !== null);
    const entries = [...Map.groupBy(summaries, continentOf)].map(([continent, countries]) => {
      const medals = addUpMedals(countries);
      return { continent, medals, total: sum(medals) };
    });
    return rankByMedals(entries);
  }

  // Here selected countries do filter: only their athletes are ranked. A medal of a
  // team counts for each of its members.
  function rankAthletes(data, selection) {
    const { athleteMedals } = data;
    const rows = selectMedalRows(data, athleteMedals, selection)
      .filter((row) => isCountrySelected(athleteMedals, row, selection));
    const athleteOf = (table, row) => table.athlete[row];
    const medalCounts = countMedals(athleteMedals, rows, athleteOf);
    const rowsByAthlete = Map.groupBy(rows, (row) => athleteMedals.athlete[row]);
    const entries = [...rowsByAthlete].map(([athlete, athleteRows]) => {
      const medals = medalCounts.get(athlete);
      // A few athletes won medals for more than one country.
      const countries = new Set(athleteRows.map((row) => athleteMedals.country[row]));
      return { athlete, countries: [...countries], medals, total: sum(medals) };
    });
    return rankByMedals(entries);
  }

  // The time chart: one series per selected country, or one for all together.
  // It always covers all years, because time is the axis of that chart.
  function buildTimeline(data, selection) {
    const everyYear = { ...selection, fromYear: FIRST_YEAR, toYear: LAST_YEAR };
    const points = createPoints(data, everyYear);
    if (selection.countries.length === 0) {
      return [{ country: null, points: addUpPoints(points) }];
    }
    return selection.countries.map((country) => ({
      country,
      points: points.filter((point) => point.country === country),
    }));
  }

  // One point for every country at every Games it took part in.
  function createPoints(data, selection) {
    const { participants } = data;
    const rows = selectRows(data, participants, selection)
      .filter((row) => isSportSelected(participants, row, selection));
    const athleteCounts = countAthletes(participants, rows);
    // If the sport was not held, there is no point. That is different from 0.
    const heldGames = new Set(rows.map((row) => participants.games[row]));
    return listParticipations(data, selection)
      .filter((entry) => heldGames.has(entry.gamesIndex))
      .map((entry) => ({
        country: entry.country,
        gamesIndex: entry.gamesIndex,
        total: sum(entry.medals),
        medalsPerMillion: medalsPerMillion([entry]),
        athletes: athleteCounts.get(entry.key) ?? 0,
        gdpPerCapita: entry.gdpPerCapita,
      }));
  }

  // The different athletes of every country at every Games. A set holds each athlete
  // once, even with several sports.
  function countAthletes(participants, rows) {
    const counts = new Map();
    const groups = Map.groupBy(rows, (row) => countryKey(participants, row));
    for (const [key, groupRows] of groups) {
      const athletes = new Set(groupRows.map((row) => participants.athlete[row]));
      counts.set(key, athletes.size);
    }
    return counts;
  }

  // All countries together. An athlete competes for one country at one Games, so
  // adding up does not count anyone twice. Values per person need a single country.
  function addUpPoints(points) {
    const groups = Map.groupBy(points, (point) => point.gamesIndex);
    return [...groups].map(([gamesIndex, group]) => ({
      gamesIndex,
      total: sum(group.map((point) => point.total)),
      athletes: sum(group.map((point) => point.athletes)),
      medalsPerMillion: null,
      gdpPerCapita: null,
    }));
  }

  // The scatter plot: one point per country. Medals, population and GDP all come from
  // the same Games, namely those where the GDP per capita of the country is known.
  function compareWithGdp(data, selection) {
    const groups = Map.groupBy(listParticipations(data, selection), (entry) => entry.country);
    return [...groups].map(([country, participations]) => {
      const known = participations.filter((entry) => entry.gdpPerCapita !== null);
      return {
        country,
        total: sum(addUpMedals(known)),
        medalsPerMillion: medalsPerMillion(known),
        gdpPerCapita: average(known.map((entry) => entry.gdpPerCapita)),
        population: average(known.map((entry) => entry.population)),
        gamesCount: participations.length,
        gamesWithPopulation: participations.filter((entry) => entry.population !== null).length,
        gamesWithGdp: known.length,
      };
    });
  }

  // The straight line that fits the points best (least squares). The points are [x, y].
  // Two points always lie on a line, so they show no trend: then the result is null.
  function fitLine(points) {
    const meanX = average(points.map(([x]) => x));
    const meanY = average(points.map(([, y]) => y));
    const spreadX = sum(points.map(([x]) => (x - meanX) ** 2));
    if (points.length < MIN_TREND_POINTS || spreadX === 0) {
      return null;
    }
    const slope = sum(points.map(([x, y]) => (x - meanX) * (y - meanY))) / spreadX;
    return { slope, intercept: meanY - slope * meanX };
  }

  // The heatmap: one row per sport with one cell per Games, the strongest sport first.
  // Sport and period are its axes, so they do not filter here. A cell exists only if
  // the sport was held and a selected country was at those Games. Otherwise 0 medals
  // would be misleading.
  function buildHeatmap(data, selection) {
    const { economy, medals, participants } = data;
    const shown = { ...selection, sport: null, fromYear: FIRST_YEAR, toYear: LAST_YEAR };
    const medalRows = selectMedalRows(data, medals, shown)
      .filter((row) => isCountrySelected(medals, row, shown));
    const medalCounts = countMedals(medals, medalRows, sportKey);
    const attendedRows = selectRows(data, economy, shown)
      .filter((row) => isCountrySelected(economy, row, shown));
    const attendedGames = new Set(attendedRows.map((row) => economy.games[row]));

    const cells = new Map();
    for (const row of selectRows(data, participants, shown)) {
      const gamesIndex = participants.games[row];
      const key = sportKey(participants, row);
      if (attendedGames.has(gamesIndex) && !cells.has(key)) {
        const count = medalCounts.get(key) ?? [0, 0, 0];
        cells.set(key, {
          sport: participants.sport[row], gamesIndex, medals: count, total: sum(count),
        });
      }
    }
    return groupBySport([...cells.values()]);
  }

  function groupBySport(cells) {
    const rows = [...Map.groupBy(cells, (cell) => cell.sport)].map(([sport, sportCells]) => ({
      sport,
      total: sum(sportCells.map((cell) => cell.total)),
      cells: sportCells,
    }));
    return rows.sort((first, second) => second.total - first.total);
  }

  // Who took part: every athlete once, with the age at their first selected Games.
  function buildDemographics(data, selection) {
    const { participants } = data;
    const groups = AGE_GROUPS.map((group) => ({ ...group, men: 0, women: 0 }));
    const result = { groups, total: 0, women: 0, unknownAge: 0 };
    for (const row of findFirstRows(data, selection)) {
      const isWoman = participants.female[row] === 1;
      const age = participants.age[row];
      result.total += 1;
      result.women += isWoman ? 1 : 0;
      if (age === null) {
        result.unknownAge += 1;
      } else {
        const group = groups.findLast((other) => other.start <= age);
        group[isWoman ? "women" : "men"] += 1;
      }
    }
    return result;
  }

  // One row for every athlete, from their first selected Games.
  function findFirstRows(data, selection) {
    const { participants } = data;
    const firstRows = new Map();
    for (const row of selectRows(data, participants, selection)) {
      const isSelected = isSportSelected(participants, row, selection)
        && isCountrySelected(participants, row, selection);
      const athlete = participants.athlete[row];
      const firstRow = firstRows.get(athlete);
      const isEarlier = firstRow === undefined
        || participants.games[row] < participants.games[firstRow];
      if (isSelected && isEarlier) {
        firstRows.set(athlete, row);
      }
    }
    return firstRows.values();
  }

  Object.assign(App, {
    sum, isGamesSelected, summarizeCountries, rankCountries, rankContinents, rankAthletes,
    buildTimeline, compareWithGdp, fitLine, buildHeatmap, buildDemographics,
  });
})();
