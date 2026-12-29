// Ranking: which countries, continents or athletes won the most medals?
import { rankAthletes, rankContinents, rankCountries } from "../calculate.js";
import {
  countryNames, describeAbsent, describeMedals, formatNumber, hideTooltip, showNoData,
  showTooltip, startDrawing,
} from "../helpers.js";

const TOP_COUNT = 10;
const ROW_HEIGHT = 30;
const BAR_PADDING = 0.3;
const LABEL_WIDTH = 235;
const TOTAL_WIDTH = 60;
const GAP = 8;
const MARK_WIDTH = 6;
// Longer names of athletes would not fit. The tooltip shows the whole name.
const MAX_NAME_LENGTH = 28;
const MEDAL_CLASSES = ["gold", "silver", "bronze"];

export function createRanking(card, { data }, { colorOf, getSelection, toggleCountry }) {
  const plot = card.querySelector(".plot");
  const note = card.querySelector(".note");
  const viewSelect = card.querySelector(".measure");
  // Every view lists its entries, best first, and explains itself in the note.
  const views = {
    countries: { listEntries: listCountries, describe: describeCountries },
    continents: { listEntries: listContinents, describe: describeContinents },
    athletes: { listEntries: listAthletes, describe: describeAthletes },
  };
  // Like on the map, this switch never spreads to other charts.
  viewSelect.addEventListener("change", () => draw(getSelection()));

  function draw(selection) {
    const view = views[viewSelect.value];
    const ranking = view.listEntries(selection);
    const rows = chooseRows(ranking);
    note.textContent = view.describe(ranking, countHiddenTies(ranking, rows), selection);
    hideTooltip();
    if (rows.length === 0) {
      showNoData(plot);
      return;
    }
    const { svg, width } = startDrawing(plot, rows.length * ROW_HEIGHT);
    const x = d3.scaleLinear()
      .domain([0, Math.max(1, d3.max(rows, (row) => row.total))])
      .range([LABEL_WIDTH, width - TOTAL_WIDTH]);
    // Positions and not names, because two athletes can have the same name.
    const y = d3.scaleBand()
      .domain(d3.range(rows.length))
      .range([0, rows.length * ROW_HEIGHT])
      .padding(BAR_PADDING);
    const groups = addRowGroups(svg, rows, y);
    addClickArea(groups, width, y);
    addMarks(groups, y);
    addLabels(groups, y);
    addBars(groups, x, y);
    addTotals(groups, x, y);
  }

  function listCountries(selection) {
    return rankCountries(data, selection).map((entry) => {
      const isSelected = selection.countries.includes(entry.country);
      return {
        ...entry,
        name: data.countries[entry.country].name,
        isSelected,
        color: isSelected ? colorOf(entry.country) : null,
      };
    });
  }

  // A continent is highlighted if a selected country lies there.
  function listContinents(selection) {
    const selected = selection.countries.map((country) => data.countries[country].continent);
    return rankContinents(data, selection).map((entry) => ({
      ...entry,
      name: entry.continent,
      isSelected: selected.includes(entry.continent),
      color: null,
    }));
  }

  // With selected countries, the color shows for which of them an athlete competed.
  function listAthletes(selection) {
    const isFiltered = selection.countries.length > 0;
    return rankAthletes(data, selection).map((entry) => ({
      ...entry,
      name: data.athleteNames[entry.athlete],
      isSelected: false,
      color: isFiltered ? colorOf(entry.countries[0]) : null,
    }));
  }

  function describeCountries(ranking, tiedCount, selection) {
    const messages = [];
    if (tiedCount > 0) {
      messages.push(`Neprikazane države z enakim številom medalj kot 10. vrstica: ${tiedCount}.`);
    }
    messages.push(describeAbsent(data, ranking, selection.countries));
    return messages.join(" ");
  }

  function describeContinents(ranking, tiedCount, selection) {
    const messages = ["Samostojni športniki in ekipa beguncev ne spadajo v nobeno celino."];
    if (selection.countries.length > 0) {
      messages.push("Krepko so označene celine izbranih držav.");
    }
    return messages.join(" ");
  }

  function describeAthletes(ranking, tiedCount) {
    const messages = ["Ekipna medalja tukaj šteje vsakemu članu ekipe."];
    if (tiedCount > 0) {
      messages.push(`Neprikazani športniki z enakim številom medalj kot 10. vrstica: ${tiedCount}.`);
    }
    return messages.join(" ");
  }

  function addRowGroups(svg, rows, y) {
    const groups = svg.selectAll("g")
      .data(rows)
      .join("g")
      .attr("class", "ranking-row")
      .attr("transform", (row, position) => `translate(0, ${y(position)})`)
      .on("mousemove", (event, row) => showTooltip(event, describeRow(row)))
      .on("mouseleave", hideTooltip);
    if (viewSelect.value === "countries") {
      groups.classed("selects-country", true)
        .on("click", (event, row) => toggleCountry(row.country));
    }
    return groups;
  }

  function describeRow(row) {
    const lines = [
      row.name,
      `Mesto: ${row.rank}, medalje: ${formatNumber(row.total)}`,
      describeMedals(row.medals),
    ];
    if (viewSelect.value === "athletes") {
      lines.push(`Država: ${countryNames(data, row.countries)}`);
    }
    return lines;
  }

  return { draw };
}

// The best ten, plus every selected entry that is not among them.
function chooseRows(ranking) {
  const isTop = (row, position) => position < TOP_COUNT && row.total > 0;
  return ranking.filter((row, position) => isTop(row, position) || row.isSelected);
}

// How many entries have as many medals as the last of the top ten, but no row?
function countHiddenTies(ranking, rows) {
  if (ranking.length <= TOP_COUNT) {
    return 0;
  }
  const lastTotal = ranking[TOP_COUNT - 1].total;
  if (lastTotal === 0) {
    return 0;
  }
  const isTied = (row) => row.total === lastTotal;
  return ranking.filter(isTied).length - rows.filter(isTied).length;
}

// The colored mark shows a selected country.
function addMarks(groups, y) {
  groups.filter((row) => row.color !== null)
    .append("rect")
    .attr("x", LABEL_WIDTH - GAP - MARK_WIDTH)
    .attr("width", MARK_WIDTH)
    .attr("height", y.bandwidth())
    .attr("fill", (row) => row.color);
}

function addLabels(groups, y) {
  groups.append("text")
    .attr("class", (row) => (row.isSelected ? "selected-label" : null))
    .attr("x", LABEL_WIDTH - MARK_WIDTH - 2 * GAP)
    .attr("y", y.bandwidth() / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "central")
    .text((row) => `${row.rank}. ${shortenName(row.name)}`);
}

function shortenName(name) {
  if (name.length <= MAX_NAME_LENGTH) {
    return name;
  }
  return `${name.slice(0, MAX_NAME_LENGTH)}…`;
}

// An invisible area, so the whole row reacts and not only the bar.
function addClickArea(groups, width, y) {
  groups.append("rect")
    .attr("class", "click-area")
    .attr("width", width)
    .attr("height", y.bandwidth());
}

function addBars(groups, x, y) {
  groups.selectAll(".bar")
    .data((row) => stackMedals(row.medals))
    .join("rect")
    .attr("class", (part) => `bar ${part.className}`)
    .attr("x", (part) => x(part.start))
    .attr("width", (part) => x(part.end) - x(part.start))
    .attr("height", y.bandwidth());
}

// Gold, silver and bronze one after another in the same bar.
function stackMedals(medals) {
  let start = 0;
  return medals.map((count, type) => {
    const part = { className: MEDAL_CLASSES[type], start, end: start + count };
    start = part.end;
    return part;
  });
}

function addTotals(groups, x, y) {
  groups.append("text")
    .attr("x", (row) => x(row.total) + GAP)
    .attr("y", y.bandwidth() / 2)
    .attr("dominant-baseline", "central")
    .text((row) => formatNumber(row.total));
}
