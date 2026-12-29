// All calculations in the browser. Nothing is drawn here.
import { FIRST_YEAR, LAST_YEAR } from "./selection.js";

const ONE_MILLION = 1_000_000;
// The youngest age of every group. The last group has no upper limit.
const AGE_GROUP_STARTS = [0, 15, 20, 25, 30, 35, 40];

export function sum(numbers) {
  return numbers.reduce((total, number) => total + number, 0);
}

export function isGamesSelected(games, selection) {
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

function countMedalsByCountry(data, selection) {
  return countMedals(data.medals, selectMedalRows(data, data.medals, selection), countryKey);
}

// The different athletes of every country at every Games. A set holds each athlete
// once, even with several sports. heldGames are the Games with the selected sport.
function collectAthletes(data, selection) {
  const { participants } = data;
  const athletes = new Map();
  const heldGames = new Set();
  for (const row of selectRows(data, participants, selection)) {
    if (isSportSelected(participants, row, selection)) {
      const key = countryKey(participants, row);
      const group = athletes.get(key) ?? new Set();
      group.add(participants.athlete[row]);
      athletes.set(key, group);
      heldGames.add(participants.games[row]);
    }
  }
  return { athletes, heldGames };
}

// One summary for every country that took part. The table "economy" has one row
// for every Games of every country, so it also tells us who took part.
export function summarizeCountries(data, selection) {
  const { economy } = data;
  const medalCounts = countMedalsByCountry(data, selection);
  const summaries = new Map();
  for (const row of selectRows(data, economy, selection)) {
    const country = economy.country[row];
    const summary = summaries.get(country) ?? createSummary(country);
    const medals = medalCounts.get(countryKey(economy, row)) ?? [0, 0, 0];
    addGames(summary, medals, economy.population[row]);
    summaries.set(country, summary);
  }
  return [...summaries.values()].map(finishSummary);
}

function createSummary(country) {
  return {
    country,
    medals: [0, 0, 0],
    gamesCount: 0,
    // Only Games with a population value count for medals per million.
    gamesWithPopulation: 0,
    medalsWithPopulation: 0,
    populationSum: 0,
  };
}

function addMedals(first, second) {
  return first.map((count, type) => count + second[type]);
}

function addGames(summary, medals, population) {
  summary.gamesCount += 1;
  summary.medals = addMedals(summary.medals, medals);
  if (population !== null) {
    summary.gamesWithPopulation += 1;
    summary.medalsWithPopulation += sum(medals);
    summary.populationSum += population;
  }
}

function finishSummary(summary) {
  return {
    country: summary.country,
    medals: summary.medals,
    total: sum(summary.medals),
    medalsPerMillion: medalsPerMillion(summary),
    gamesCount: summary.gamesCount,
    gamesWithPopulation: summary.gamesWithPopulation,
  };
}

function medalsPerMillion(summary) {
  if (summary.gamesWithPopulation === 0) {
    return null;
  }
  const averagePopulation = summary.populationSum / summary.gamesWithPopulation;
  return (summary.medalsWithPopulation / averagePopulation) * ONE_MILLION;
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

export function rankCountries(data, selection) {
  return rankByMedals(summarizeCountries(data, selection));
}

export function rankContinents(data, selection) {
  const medalsByContinent = new Map();
  for (const { country, medals } of summarizeCountries(data, selection)) {
    const { continent } = data.countries[country];
    // Special teams, such as the refugees, belong to no continent.
    if (continent !== null) {
      const before = medalsByContinent.get(continent) ?? [0, 0, 0];
      medalsByContinent.set(continent, addMedals(before, medals));
    }
  }
  const entries = [...medalsByContinent].map(([continent, medals]) => ({
    continent, medals, total: sum(medals),
  }));
  return rankByMedals(entries);
}

// Here selected countries do filter: only their athletes are ranked. A medal of a
// team counts for each of its members.
export function rankAthletes(data, selection) {
  const { athleteMedals } = data;
  const rows = selectMedalRows(data, athleteMedals, selection)
    .filter((row) => isCountrySelected(athleteMedals, row, selection));
  const medalCounts = countMedals(athleteMedals, rows, (table, row) => table.athlete[row]);
  // A few athletes won medals for more than one country.
  const countries = new Map();
  for (const row of rows) {
    const athlete = athleteMedals.athlete[row];
    const group = countries.get(athlete) ?? new Set();
    group.add(athleteMedals.country[row]);
    countries.set(athlete, group);
  }
  const entries = [...medalCounts].map(([athlete, medals]) => ({
    athlete, countries: [...countries.get(athlete)], medals, total: sum(medals),
  }));
  return rankByMedals(entries);
}

// The time chart: one series per selected country, or one for all together.
// It always covers all years, because time is the axis of that chart.
export function buildTimeline(data, selection) {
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
  const { economy } = data;
  const medalCounts = countMedalsByCountry(data, selection);
  const { athletes, heldGames } = collectAthletes(data, selection);
  const points = [];
  for (const row of selectRows(data, economy, selection)) {
    const gamesIndex = economy.games[row];
    // If the sport was not held, there is no point. That is different from 0.
    if (heldGames.has(gamesIndex)) {
      const country = economy.country[row];
      const key = countryKey(economy, row);
      const summary = createSummary(country);
      addGames(summary, medalCounts.get(key) ?? [0, 0, 0], economy.population[row]);
      points.push({
        ...finishSummary(summary),
        gamesIndex,
        athletes: athletes.get(key)?.size ?? 0,
        gdpPerCapita: gdpPerCapita(economy, row),
      });
    }
  }
  return points;
}

function gdpPerCapita(economy, row) {
  const gdp = economy.gdp[row];
  const population = economy.population[row];
  if (gdp === null || population === null) {
    return null;
  }
  return gdp / population;
}

// All countries together. An athlete competes for one country at one Games, so
// adding up does not count anyone twice. Values per person need a single country.
function addUpPoints(points) {
  const sums = new Map();
  for (const point of points) {
    const total = sums.get(point.gamesIndex) ?? {
      gamesIndex: point.gamesIndex,
      total: 0,
      athletes: 0,
      medalsPerMillion: null,
      gdpPerCapita: null,
    };
    total.total += point.total;
    total.athletes += point.athletes;
    sums.set(point.gamesIndex, total);
  }
  return [...sums.values()];
}

// The scatter plot: one point per country. Medals, population and GDP all come from
// the same Games, namely those where the GDP per capita of the country is known.
export function compareWithGdp(data, selection) {
  const { economy } = data;
  const medalCounts = countMedalsByCountry(data, selection);
  const groups = new Map();
  for (const row of selectRows(data, economy, selection)) {
    const country = economy.country[row];
    const group = groups.get(country)
      ?? { summary: createSummary(country), gdpValues: [], gamesCount: 0 };
    group.gamesCount += 1;
    const gdp = gdpPerCapita(economy, row);
    if (gdp !== null) {
      const medals = medalCounts.get(countryKey(economy, row)) ?? [0, 0, 0];
      addGames(group.summary, medals, economy.population[row]);
      group.gdpValues.push(gdp);
    }
    groups.set(country, group);
  }
  return [...groups.values()].map(({ summary, gdpValues, gamesCount }) => ({
    ...finishSummary(summary),
    gamesCount,
    gamesWithGdp: gdpValues.length,
    gdpPerCapita: average(gdpValues),
  }));
}

function average(numbers) {
  return numbers.length === 0 ? null : sum(numbers) / numbers.length;
}

// The heatmap: one row per sport with one cell per Games, the strongest sport first.
// Sport and period are its axes, so they do not filter here. A cell exists only if
// the sport was held and a selected country was at those Games. Otherwise 0 medals
// would be misleading.
export function buildHeatmap(data, selection) {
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
  const rows = new Map();
  for (const cell of cells) {
    const row = rows.get(cell.sport) ?? { sport: cell.sport, total: 0, cells: [] };
    row.total += cell.total;
    row.cells.push(cell);
    rows.set(cell.sport, row);
  }
  return [...rows.values()].sort((first, second) => second.total - first.total);
}

// Who took part: every athlete once, with the age at their first selected Games.
export function buildDemographics(data, selection) {
  const { participants } = data;
  const groups = AGE_GROUP_STARTS.map((start) => ({ start, men: 0, women: 0 }));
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
