// Scatter plot: do rich countries win more medals?
import { compareWithGdp } from "../calculate.js";
import {
  MEDAL_MEASURES, VALUE_TICK_COUNT, addValueAxis, countryNames, describeAbsent,
  formatDecimal, formatNumber, hideTooltip, showNoData, showTooltip, startDrawing,
} from "../helpers.js";

const HEIGHT = 390;
const MARGIN = { top: 32, right: 30, bottom: 52, left: 58 };
const TITLE_Y = 14;
const GDP_TICKS = [10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000];
// Free space left of the poorest and right of the richest country.
const GDP_MARGIN = 1.3;
const DOT_RADIUS = 5;
const SELECTED_RADIUS = 7;
const LABEL_GAP = 5;

export function createScatter(card, { data }, { colorOf, getSelection, toggleCountry }) {
  const plot = card.querySelector(".plot");
  const note = card.querySelector(".note");
  const measureSelect = card.querySelector(".measure");
  // Like on the map, this switch never spreads to other charts.
  measureSelect.addEventListener("change", () => draw(getSelection()));

  function draw(selection) {
    const measure = MEDAL_MEASURES[measureSelect.value];
    const summaries = compareWithGdp(data, selection);
    const points = summaries.filter((summary) => summary.gdpPerCapita !== null);
    hideTooltip();
    note.textContent = describeMissing(summaries, selection.countries);
    if (points.length === 0) {
      showNoData(plot);
      return;
    }
    const { svg, width } = startDrawing(plot, HEIGHT);
    const x = createGdpScale(points, width);
    const y = d3.scaleLinear()
      .domain([0, d3.max(points, measure.read) || 1])
      .nice(VALUE_TICK_COUNT)
      .range([HEIGHT - MARGIN.bottom, MARGIN.top]);
    addAxes(svg, x, y, measure);
    const isSelected = (point) => selection.countries.includes(point.country);
    // Selected countries come last, so no other point covers them.
    const drawingOrder = d3.sort(points, isSelected);
    addPoints(svg, drawingOrder, isSelected, x, (point) => y(measure.read(point)));
    addNames(svg, points.filter(isSelected), x, (point) => y(measure.read(point)));
  }

  function addPoints(svg, points, isSelected, x, readY) {
    svg.append("g")
      .selectAll("circle")
      .data(points)
      .join("circle")
      .attr("class", "point clickable")
      .classed("point-selected", isSelected)
      .attr("cx", (point) => x(point.gdpPerCapita))
      .attr("cy", readY)
      .attr("r", (point) => (isSelected(point) ? SELECTED_RADIUS : DOT_RADIUS))
      .style("fill", (point) => (isSelected(point) ? colorOf(point.country) : null))
      .on("click", (event, point) => toggleCountry(point.country))
      .on("mousemove", (event, point) => showTooltip(event, describePoint(point)))
      .on("mouseleave", hideTooltip);
  }

  // Names point to the middle of the chart, so they are never cut off.
  function addNames(svg, points, x, readY) {
    const middle = d3.mean(x.range());
    const isLeft = (point) => x(point.gdpPerCapita) < middle;
    const gap = SELECTED_RADIUS + LABEL_GAP;
    svg.append("g")
      .selectAll("text")
      .data(points)
      .join("text")
      .attr("class", "point-label")
      .attr("x", (point) => x(point.gdpPerCapita) + (isLeft(point) ? gap : -gap))
      .attr("y", readY)
      .attr("dominant-baseline", "central")
      .attr("text-anchor", (point) => (isLeft(point) ? "start" : "end"))
      .text((point) => data.countries[point.country].name);
  }

  function describePoint(point) {
    return [
      data.countries[point.country].name,
      `Medalje: ${formatNumber(point.total)}`,
      `Medalje na milijon prebivalcev: ${formatDecimal(point.medalsPerMillion)}`,
      `Povprečni BDP na prebivalca: ${formatNumber(point.gdpPerCapita)} USD`,
      `Upoštevane igre: ${point.gamesWithGdp} od ${point.gamesCount}`,
    ];
  }

  function describeMissing(summaries, selectedCountries) {
    const missing = summaries
      .filter((summary) => summary.gdpPerCapita === null)
      .map((summary) => summary.country);
    const messages = [];
    if (missing.length > 0) {
      messages.push(`Države brez podatka o BDP niso prikazane: ${missing.length}.`);
    }
    const selectedMissing = selectedCountries.filter((country) => missing.includes(country));
    if (selectedMissing.length > 0) {
      messages.push(`Med izbranimi: ${countryNames(data, selectedMissing)}.`);
    }
    messages.push(describeAbsent(data, summaries, selectedCountries));
    return messages.join(" ");
  }

  return { draw };
}

// Logarithmic: equal distances mean "so many times richer". On a normal axis, all
// poor countries would lie on top of each other.
function createGdpScale(points, width) {
  const [lowest, highest] = d3.extent(points, (point) => point.gdpPerCapita);
  return d3.scaleLog()
    .domain([lowest / GDP_MARGIN, highest * GDP_MARGIN])
    .range([MARGIN.left, width - MARGIN.right]);
}

function addAxes(svg, x, y, measure) {
  addValueAxis(svg, x, y, measure);
  svg.append("text")
    .attr("class", "panel-title")
    .attr("y", TITLE_Y)
    .text(measure.title);

  const [lowest, highest] = x.domain();
  const ticks = GDP_TICKS.filter((tick) => tick >= lowest && tick <= highest);
  const axis = d3.axisBottom(x).tickValues(ticks).tickFormat(formatNumber);
  svg.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0, ${HEIGHT - MARGIN.bottom})`)
    .call(axis);
  svg.append("text")
    .attr("class", "panel-title")
    .attr("x", x.range()[1])
    .attr("y", HEIGHT - LABEL_GAP)
    .attr("text-anchor", "end")
    .text("BDP na prebivalca (tekoči ameriški dolarji, logaritemska os)");
}
