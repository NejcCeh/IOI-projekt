// The selection: what the user is looking at. This is the only file that knows
// the difference between linked and unlinked mode.

export const MAX_COUNTRIES = 5;
export const FIRST_YEAR = 1896;
export const LAST_YEAR = 2016;

// null means "no filter". Countries and sport are positions in the data lists.
export const EMPTY_SELECTION = {
  countries: [],
  sport: null,
  fromYear: FIRST_YEAR,
  toYear: LAST_YEAR,
  season: null,
  medal: null,
};

// The first five were chosen by calculation: they stay apart with red-green color
// blindness and are not close to gold, silver or bronze. The other five are only
// needed in unlinked mode, where charts can have different countries.
const COUNTRY_COLORS = [
  "#127d9d", "#b21f41", "#1d0caa", "#1a1a1a", "#c846f8",
  "#7541b8", "#5f115c", "#d3329d", "#af73c9", "#33437d",
];

const SHARED = "shared";

export function isLinkedMode() {
  const mode = new URLSearchParams(window.location.search).get("mode");
  return mode !== "unlinked";
}

export function createStore(isLinked) {
  const drawFunctions = new Map();
  const selections = new Map();
  const colors = new Map();

  // Linked: all charts read one shared selection. Unlinked: each has its own.
  function selectionKey(chartId) {
    return isLinked ? SHARED : chartId;
  }

  function getSelection(chartId) {
    return selections.get(selectionKey(chartId)) ?? EMPTY_SELECTION;
  }

  function drawChart(chartId) {
    drawFunctions.get(chartId)(getSelection(chartId));
  }

  function drawAll() {
    for (const chartId of drawFunctions.keys()) {
      drawChart(chartId);
    }
  }

  function addChart(chartId, draw) {
    drawFunctions.set(chartId, draw);
    drawChart(chartId);
  }

  // Every change of the selection goes through here.
  function select(chartId, change) {
    const key = selectionKey(chartId);
    selections.set(key, { ...getSelection(chartId), ...change });
    updateColors(colors, selections);
    for (const otherId of drawFunctions.keys()) {
      if (selectionKey(otherId) === key) {
        drawChart(otherId);
      }
    }
  }

  // Returns false if nothing changed because the maximum is already selected.
  function toggleCountry(chartId, country) {
    const { countries } = getSelection(chartId);
    if (countries.includes(country)) {
      select(chartId, { countries: countries.filter((other) => other !== country) });
      return true;
    }
    if (countries.length === MAX_COUNTRIES) {
      return false;
    }
    select(chartId, { countries: [...countries, country] });
    return true;
  }

  function colorOf(country) {
    return colors.get(country);
  }

  return { addChart, colorOf, drawAll, getSelection, select, toggleCountry };
}

// A country keeps one color in all charts, in both modes, while it is selected.
function updateColors(colors, selections) {
  const selected = new Set();
  for (const selection of selections.values()) {
    selection.countries.forEach((country) => selected.add(country));
  }
  for (const country of colors.keys()) {
    if (!selected.has(country)) {
      colors.delete(country);
    }
  }
  for (const country of selected) {
    if (!colors.has(country)) {
      colors.set(country, findFreeColor(colors));
    }
  }
}

function findFreeColor(colors) {
  const used = [...colors.values()];
  const free = COUNTRY_COLORS.find((color) => !used.includes(color));
  // More than 10 countries is only possible in unlinked mode; then colors repeat.
  return free ?? COUNTRY_COLORS[used.length % COUNTRY_COLORS.length];
}
