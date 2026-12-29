// Demographics: who takes part? Age groups with men and women side by side.
import { buildDemographics } from "../calculate.js";
import {
  MEDAL_TYPE_NOTE, VALUE_TICK_COUNT, addValueAxis, formatDecimal, formatNumber,
  hideTooltip, showNoData, showTooltip, startDrawing,
} from "../helpers.js";

const HEIGHT = 330;
const MARGIN = { top: 42, right: 16, bottom: 48, left: 58 };
const MIN_WIDTH = 640;
const TITLE_Y = 14;
const GROUP_PADDING = 0.35;
const BAR_PADDING = 0.06;
const VALUE_GAP = 5;
const SEXES = [
  { key: "men", name: "Moški" },
  { key: "women", name: "Ženske" },
];

export function createDemographics(card, { data }) {
  const plot = card.querySelector(".plot");
  const note = card.querySelector(".note");
  const womenShare = card.querySelector(".women-share");

  function draw(selection) {
    const { groups, total, women, unknownAge } = buildDemographics(data, selection);
    hideTooltip();
    womenShare.textContent = describeWomenShare(women, total);
    note.textContent = describeCounting(unknownAge, selection);
    // If no age is known, there is nothing to draw, but the share above still helps.
    if (total === unknownAge) {
      showNoData(plot);
      return;
    }
    const { svg, width } = startDrawing(plot, HEIGHT, MIN_WIDTH);
    const x = d3.scaleBand()
      .domain(groups.map((group) => group.start))
      .range([MARGIN.left, width - MARGIN.right])
      .padding(GROUP_PADDING);
    const y = d3.scaleLinear()
      .domain([0, d3.max(groups, (group) => Math.max(group.men, group.women))])
      .nice(VALUE_TICK_COUNT)
      .range([HEIGHT - MARGIN.bottom, MARGIN.top]);
    const labels = labelGroups(groups);
    addAxes(svg, x, y, labels);
    addBars(svg, groups, x, y, labels);
  }

  return { draw };
}

function describeWomenShare(women, total) {
  if (total === 0) {
    return "";
  }
  const share = formatDecimal((100 * women) / total);
  return `Delež žensk: ${share} % (${formatNumber(women)} od ${formatNumber(total)})`;
}

function describeCounting(unknownAge, selection) {
  const messages = [
    "Vsak športnik je štet enkrat, s starostjo na svojih prvih igrah v tem izboru.",
  ];
  if (unknownAge > 0) {
    messages.push(`Starost ni znana: ${formatNumber(unknownAge)}.`);
  }
  if (selection.medal !== null) {
    messages.push(MEDAL_TYPE_NOTE);
  }
  return messages.join(" ");
}

// For example "do 14", "15–19" and "40 in več", stored under the start of the group.
function labelGroups(groups) {
  const labels = new Map();
  groups.forEach((group, position) => {
    const next = groups[position + 1];
    if (next === undefined) {
      labels.set(group.start, `${group.start} in več`);
    } else if (position === 0) {
      labels.set(group.start, `do ${next.start - 1}`);
    } else {
      labels.set(group.start, `${group.start}–${next.start - 1}`);
    }
  });
  return labels;
}

function addAxes(svg, x, y, labels) {
  addValueAxis(svg, x, y, { format: formatNumber });
  svg.append("text")
    .attr("class", "panel-title")
    .attr("y", TITLE_Y)
    .text("Število športnikov");
  const axis = d3.axisBottom(x).tickFormat((start) => labels.get(start));
  svg.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0, ${HEIGHT - MARGIN.bottom})`)
    .call(axis);
  svg.append("text")
    .attr("class", "panel-title")
    .attr("x", x.range()[1])
    .attr("y", HEIGHT - VALUE_GAP)
    .attr("text-anchor", "end")
    .text("Starost v letih");
}

function addBars(svg, groups, x, y, labels) {
  const xInGroup = d3.scaleBand()
    .domain(SEXES.map((sex) => sex.key))
    .range([0, x.bandwidth()])
    .padding(BAR_PADDING);
  const groupElements = svg.append("g")
    .selectAll("g")
    .data(groups)
    .join("g")
    .attr("transform", (group) => `translate(${x(group.start)}, 0)`)
    .on("mousemove", (event, group) => showTooltip(event, describeGroup(group, labels)))
    .on("mouseleave", hideTooltip);
  // The whole column reacts, so that small bars are easy to hit.
  groupElements.append("rect")
    .attr("class", "click-area")
    .attr("y", MARGIN.top)
    .attr("width", x.bandwidth())
    .attr("height", HEIGHT - MARGIN.top - MARGIN.bottom);
  for (const { key } of SEXES) {
    groupElements.append("rect")
      .attr("class", key)
      .attr("x", xInGroup(key))
      .attr("y", (group) => y(group[key]))
      .attr("width", xInGroup.bandwidth())
      .attr("height", (group) => y(0) - y(group[key]));
    groupElements.append("text")
      .attr("class", "bar-value")
      .attr("x", xInGroup(key) + xInGroup.bandwidth() / 2)
      .attr("y", (group) => y(group[key]) - VALUE_GAP)
      .text((group) => formatNumber(group[key]));
  }
}

function describeGroup(group, labels) {
  const counts = SEXES.map(({ key, name }) => `${name}: ${formatNumber(group[key])}`);
  return [`Starost: ${labels.get(group.start)}`, ...counts];
}
