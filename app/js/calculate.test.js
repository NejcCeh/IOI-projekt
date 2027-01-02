// Run: node --test app/js/calculate.test.js
const assert = require("node:assert/strict");
const { test } = require("node:test");

require("./app.js");
require("./selection.js");
require("./calculate.js");

const {
  EMPTY_SELECTION, buildDemographics, buildHeatmap, buildTimeline, compareWithGdp,
  fitLine, rankAthletes, rankContinents, rankCountries, summarizeCountries,
} = App;

// Country 0 has no population for 1952, country 1 never has one.
const data = {
  games: [
    { year: 1952, season: "summer" },
    { year: 1960, season: "summer" },
    { year: 1960, season: "winter" },
  ],
  countries: [{ continent: "Evropa" }, { continent: null }],
  economy: {
    games: [0, 1, 2, 0],
    country: [0, 0, 0, 1],
    population: [null, 1_000_000, 3_000_000, null],
    gdp: [null, 5_000_000, null, null],
  },
  medals: {
    games: [0, 1, 2, 2, 0],
    country: [0, 0, 0, 0, 1],
    sport: [0, 0, 1, 1, 0],
    type: [0, 0, 1, 2, 0],
    count: [100, 4, 1, 1, 3],
  },
  // Athlete 7 competes in two sports in 1952. Sport 1 is not held in summer 1960.
  participants: {
    games: [0, 0, 0, 1, 2, 0],
    country: [0, 0, 0, 0, 0, 1],
    sport: [0, 1, 0, 0, 1, 0],
    athlete: [7, 7, 8, 7, 9, 10],
    female: [1, 1, 0, 1, 0, 0],
    age: [19, 19, 40, 27, null, 14],
  },
  // Athlete 7 wins for both countries.
  athleteMedals: {
    games: [0, 1, 0, 1],
    country: [0, 1, 0, 0],
    sport: [0, 0, 0, 0],
    type: [2, 0, 0, 0],
    athlete: [7, 7, 8, 9],
    count: [1, 1, 2, 1],
  },
};

function summaryOf(country, change = {}) {
  const summaries = summarizeCountries(data, { ...EMPTY_SELECTION, ...change });
  return summaries.find((summary) => summary.country === country);
}

test("medals per million uses only Games with a population value", () => {
  const summary = summaryOf(0);
  assert.equal(summary.total, 106);
  // 6 medals from 1960, average population 2 million. The 100 from 1952 are left out.
  assert.equal(summary.medalsPerMillion, 3);
  assert.equal(summary.gamesWithPopulation, 2);
  assert.equal(summary.gamesCount, 3);
});

test("a country without population has no medals per million, not zero", () => {
  assert.equal(summaryOf(1).medalsPerMillion, null);
  assert.equal(summaryOf(1).total, 3);
});

test("taking part without medals gives 0, not taking part gives no summary", () => {
  assert.equal(summaryOf(1, { sport: 1 }).total, 0);
  assert.equal(summaryOf(1, { fromYear: 1960 }), undefined);
});

test("a sport that was not held at the selected Games gives no summaries, not 0", () => {
  const impossible = { ...EMPTY_SELECTION, sport: 0, season: "winter" };
  assert.equal(summarizeCountries(data, impossible).length, 0);
  assert.equal(compareWithGdp(data, impossible).length, 0);
});

test("season, sport and medal type filter the medals", () => {
  assert.deepEqual(summaryOf(0, { season: "winter" }).medals, [0, 1, 1]);
  assert.deepEqual(summaryOf(0, { sport: 0 }).medals, [104, 0, 0]);
  assert.deepEqual(summaryOf(0, { medal: 2 }).medals, [0, 0, 1]);
});

test("countries with equal medals share a rank", () => {
  const ranks = rankCountries(data, { ...EMPTY_SELECTION, sport: 1, medal: 0 });
  assert.deepEqual(ranks.map((summary) => summary.rank), [1, 1]);
});

function timelineOf(change) {
  return buildTimeline(data, { ...EMPTY_SELECTION, ...change });
}

test("the time chart counts an athlete with two sports once", () => {
  const [{ points }] = timelineOf({ countries: [0] });
  assert.deepEqual(points.map((point) => point.athletes), [2, 1, 1]);
});

test("the time chart covers all years, even with a selected period", () => {
  const [{ points }] = timelineOf({ countries: [0], fromYear: 1960 });
  assert.deepEqual(points.map((point) => point.total), [100, 4, 2]);
});

test("a sport that was not held has no point, not 0", () => {
  const [{ points }] = timelineOf({ countries: [0], sport: 1 });
  assert.deepEqual(points.map((point) => point.gamesIndex), [0, 2]);
  assert.equal(points[0].total, 0);
});

test("GDP per capita needs both GDP and population", () => {
  const [{ points }] = timelineOf({ countries: [0] });
  assert.deepEqual(points.map((point) => point.gdpPerCapita), [null, 5, null]);
});

test("without a selected country, all countries are added up", () => {
  const [{ country, points }] = timelineOf({});
  assert.equal(country, null);
  assert.equal(points[0].total, 103);
  assert.equal(points[0].athletes, 3);
  assert.equal(points[0].medalsPerMillion, null);
});

function gdpPointsOf(change = {}) {
  return compareWithGdp(data, { ...EMPTY_SELECTION, ...change });
}

test("the scatter plot takes medals, population and GDP from the same Games", () => {
  const [point] = gdpPointsOf();
  // Only summer 1960 has a GDP: 4 medals, 1 million people, 5 million dollars.
  assert.equal(point.total, 4);
  assert.equal(point.medalsPerMillion, 4);
  assert.equal(point.gdpPerCapita, 5);
  assert.equal(point.gamesWithGdp, 1);
  assert.equal(point.gamesCount, 3);
});

test("the GDP per capita of a period is the average of its Games", () => {
  const economy = { ...data.economy, gdp: [null, 5_000_000, 21_000_000, null] };
  const [point] = compareWithGdp({ ...data, economy }, EMPTY_SELECTION);
  // 5 and 7 dollars per person; 6 medals and on average 2 million people.
  assert.equal(point.gdpPerCapita, 6);
  assert.equal(point.medalsPerMillion, 3);
  assert.equal(point.population, 2_000_000);
});

test("the population in the scatter plot follows the selected period", () => {
  const economy = { ...data.economy, gdp: [null, 5_000_000, 21_000_000, null] };
  const winter = { ...EMPTY_SELECTION, season: "winter" };
  const [point] = compareWithGdp({ ...data, economy }, winter);
  assert.equal(point.population, 3_000_000);
});

test("a country without GDP has no GDP value, not zero", () => {
  assert.equal(gdpPointsOf()[1].gdpPerCapita, null);
});

test("the trend line is the least squares line", () => {
  assert.deepEqual(fitLine([[0, 1], [1, 3], [2, 5]]), { slope: 2, intercept: 1 });
  assert.deepEqual(fitLine([[0, 0], [1, 3], [2, 0]]), { slope: 0, intercept: 1 });
});

test("too few points or equal x values have no trend line", () => {
  assert.equal(fitLine([]), null);
  assert.equal(fitLine([[0, 1], [1, 3]]), null);
  assert.equal(fitLine([[2, 1], [2, 3], [2, 5]]), null);
});

function heatmapOf(change) {
  return buildHeatmap(data, { ...EMPTY_SELECTION, ...change });
}

test("the heatmap adds up selected countries, strongest sport first", () => {
  const rows = heatmapOf({ countries: [0, 1] });
  assert.deepEqual(rows.map((row) => [row.sport, row.total]), [[0, 107], [1, 2]]);
  assert.equal(rows[0].cells[0].total, 103);
});

test("sport and period do not filter the heatmap, season does", () => {
  assert.deepEqual(heatmapOf({ sport: 1, fromYear: 1960 }), heatmapOf({}));
  assert.deepEqual(heatmapOf({ season: "winter" }).map((row) => row.sport), [1]);
});

test("a heatmap cell needs the sport and the country at those Games", () => {
  const rows = heatmapOf({ countries: [1] });
  assert.deepEqual(rows.map((row) => row.cells.map((cell) => cell.gamesIndex)), [[0], [0]]);
  // Sport 1 was held in 1952, but country 1 won nothing there.
  assert.equal(rows[1].total, 0);
});

test("athletes with equal medals share a rank, more gold is listed first", () => {
  const ranking = rankAthletes(data, EMPTY_SELECTION);
  assert.deepEqual(ranking.map((entry) => entry.athlete), [8, 7, 9]);
  assert.deepEqual(ranking.map((entry) => entry.rank), [1, 1, 3]);
  assert.deepEqual(ranking[1].countries, [0, 1]);
});

test("a selected country filters the athletes and their medals", () => {
  const ranking = rankAthletes(data, { ...EMPTY_SELECTION, countries: [1] });
  assert.deepEqual(ranking.map((entry) => [entry.athlete, entry.total]), [[7, 1]]);
});

test("continents add up their countries; teams without continent are left out", () => {
  const [europe, ...others] = rankContinents(data, EMPTY_SELECTION);
  assert.equal(europe.continent, "Evropa");
  assert.equal(europe.total, 106);
  assert.equal(others.length, 0);
});

function demographicsOf(change) {
  return buildDemographics(data, { ...EMPTY_SELECTION, ...change });
}

test("every athlete counts once, with the age at the first selected Games", () => {
  const { total, women, unknownAge, groups } = demographicsOf({});
  assert.deepEqual([total, women, unknownAge], [4, 1, 1]);
  const filled = groups.filter((group) => group.men + group.women > 0);
  assert.deepEqual(filled, [
    { start: 0, label: "do 14", men: 1, women: 0 },
    { start: 15, label: "15–19", men: 0, women: 1 },
    { start: 40, label: "40 in več", men: 1, women: 0 },
  ]);
});

test("the period decides which Games are the first", () => {
  const { groups } = demographicsOf({ fromYear: 1960 });
  assert.equal(groups.find((group) => group.start === 25).women, 1);
});

test("country and sport filter the demographics, medal type does not", () => {
  assert.equal(demographicsOf({ countries: [1] }).total, 1);
  assert.equal(demographicsOf({ sport: 1 }).total, 2);
  assert.equal(demographicsOf({ medal: 0 }).total, 4);
});
