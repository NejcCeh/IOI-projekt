// Small helpers shared by all charts: numbers, texts, tooltip and drawing area.
(function () {
  const { FIRST_YEAR, LAST_YEAR } = App;

  const MEDAL_NAMES = ["zlate", "srebrne", "bronaste"];
  const SEASON_NAMES = { summer: "poletne", winter: "zimske" };

  const wholeNumber = new Intl.NumberFormat("sl-SI", { maximumFractionDigits: 0 });
  const smallNumber = new Intl.NumberFormat("sl-SI", { maximumFractionDigits: 2 });

  function formatNumber(number) {
    return wholeNumber.format(number);
  }

  function formatDecimal(number) {
    return smallNumber.format(number);
  }

  // What a chart can show about medals. "read" takes a summary from calculate.js.
  const MEDAL_MEASURES = {
    total: {
      title: "Število medalj",
      read: (summary) => summary.total,
      format: formatNumber,
    },
    perMillion: {
      title: "Medalje na milijon prebivalcev",
      read: (summary) => summary.medalsPerMillion,
      format: formatDecimal,
    },
  };

  function listShownSeasons({ season }) {
    return season === null ? Object.keys(SEASON_NAMES) : [season];
  }

  function countryNames(data, countries) {
    return countries.map((country) => data.countries[country].name).join(", ");
  }

  function describePeriod({ fromYear, toYear }) {
    if (fromYear === FIRST_YEAR && toYear === LAST_YEAR) {
      return "vsa leta";
    }
    return fromYear === toYear ? String(fromYear) : `${fromYear}–${toYear}`;
  }

  // The subtitle of a chart, for example "Francija · Judo · 2000–2016 · …".
  function describeSelection(data, selection) {
    const { countries, sport, season, medal } = selection;
    const parts = [
      countries.length === 0 ? "vse države" : countryNames(data, countries),
      sport === null ? "vsi športi" : data.sports[sport].name,
      describePeriod(selection),
      season === null ? "poletne in zimske igre" : `${SEASON_NAMES[season]} igre`,
      medal === null ? "vse medalje" : `${MEDAL_NAMES[medal]} medalje`,
    ];
    return parts.join(" · ");
  }

  // Names the selected countries that took no part in the selected Games. Without any
  // summaries there is no data at all, and the chart already says so.
  function describeAbsent(data, summaries, selectedCountries) {
    const present = summaries.map((summary) => summary.country);
    const absent = selectedCountries.filter((country) => !present.includes(country));
    if (summaries.length === 0 || absent.length === 0) {
      return "";
    }
    return `Na izbranih igrah niso nastopile: ${countryNames(data, absent)}.`;
  }

  // A narrower chart would have no room for its labels; the card scrolls instead.
  const MIN_CHART_WIDTH = 420;

  function chartWidth(container, minWidth = MIN_CHART_WIDTH) {
    return Math.max(container.clientWidth, minWidth);
  }

  // The tooltip belongs to the old drawing, so it disappears with it.
  function clearPlot(container) {
    container.replaceChildren();
    hideTooltip();
  }

  // Empties the container and returns a new drawing as wide as the container.
  // It is not scaled, so text keeps its real size.
  function startDrawing(container, height, minWidth = MIN_CHART_WIDTH) {
    clearPlot(container);
    const width = chartWidth(container, minWidth);
    const svg = d3.select(container).append("svg");
    svg.attr("width", width).attr("height", height);
    return { svg, width };
  }

  const VALUE_TICK_COUNT = 4;

  // From 0 at the bottom to a round number at the top.
  function createValueScale(highest, bottom, top) {
    return d3.scaleLinear()
      .domain([0, highest || 1])
      .nice(VALUE_TICK_COUNT)
      .range([bottom, top]);
  }

  // Numbers on the left with horizontal grid lines.
  function addValueAxis(svg, x, y, measure, values = y.ticks(VALUE_TICK_COUNT)) {
    const [left, right] = x.range();
    let ticks = values;
    if (measure.format === formatNumber) {
      ticks = ticks.filter(Number.isInteger);
    }
    const axis = d3.axisLeft(y)
      .tickValues(ticks)
      .tickFormat(measure.format)
      // Long ticks to the right make the grid lines.
      .tickSize(left - right);
    svg.append("g")
      .attr("class", "axis grid")
      .attr("transform", `translate(${left}, 0)`)
      .call(axis);
  }

  function addBottomAxis(svg, axis, top) {
    svg.append("g")
      .attr("class", "axis")
      .attr("transform", `translate(0, ${top})`)
      .call(axis);
  }

  function addTitle(svg, text, y) {
    return svg.append("text").attr("class", "panel-title").attr("y", y).text(text);
  }

  function showNoData(container) {
    const message = document.createElement("p");
    message.className = "no-data-message";
    message.textContent = "Za ta izbor ni podatkov.";
    clearPlot(container);
    container.append(message);
  }

  const TOOLTIP_DISTANCE = 14;
  const tooltip = document.getElementById("tooltip");

  function showTooltip(event, lines) {
    tooltip.replaceChildren();
    for (const line of lines) {
      const row = document.createElement("div");
      row.textContent = line;
      tooltip.append(row);
    }
    tooltip.hidden = false;
    // Keep the tooltip inside the window at the right and bottom edge.
    const maxLeft = window.innerWidth - tooltip.offsetWidth - TOOLTIP_DISTANCE;
    const maxTop = window.innerHeight - tooltip.offsetHeight - TOOLTIP_DISTANCE;
    tooltip.style.left = `${Math.min(event.clientX + TOOLTIP_DISTANCE, maxLeft)}px`;
    tooltip.style.top = `${Math.min(event.clientY + TOOLTIP_DISTANCE, maxTop)}px`;
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  function describeMedals([gold, silver, bronze]) {
    return `Zlate: ${gold}, srebrne: ${silver}, bronaste: ${bronze}`;
  }

  Object.assign(App, {
    SEASON_NAMES, formatNumber, formatDecimal, MEDAL_MEASURES, listShownSeasons,
    countryNames, describeSelection, describeAbsent, chartWidth, startDrawing,
    createValueScale, addValueAxis, addBottomAxis, addTitle, showNoData, showTooltip,
    hideTooltip, describeMedals,
  });
})();
