// Scatter plot: do rich countries win more medals?
(function () {
  const {
    MEDAL_MEASURES, data, addBottomAxis, addTitle, addValueAxis, compareWithGdp,
    countryNames, describeAbsent, fitLine, formatDecimal, formatNumber, hideTooltip,
    showNoData, showTooltip, startDrawing,
  } = App;

  const HEIGHT = 560;
  const MARGIN = { top: 32, right: 30, bottom: 52, left: 58 };
  const TITLE_Y = 14;
  const GDP_TICKS = [10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000];
  const VALUE_TICKS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const MIN_VALUE_TICKS = 4;
  const TREND_CLIP_ID = "trend-clip";
  // Free space left of the poorest and right of the richest country.
  const GDP_MARGIN = 1.3;
  const DOT_RADIUS = 5;
  const SELECTED_RADIUS = 7;
  const LABEL_GAP = 5;

  function createScatter(parts, { colorOf, getSelection, toggleCountry }) {
    const { card, plot, note, measureSelect } = parts;
    const trendToggle = card.querySelector(".trend-toggle");
    const trendLegend = card.querySelector(".trend-legend");

    // This switch belongs to this chart only, like the one for the measure.
    trendToggle.addEventListener("change", () => draw(getSelection()));

    function draw(selection) {
      const measure = MEDAL_MEASURES[measureSelect.value];
      const summaries = compareWithGdp(data, selection);
      const points = summaries.filter((summary) => summary.gdpPerCapita !== null);
      const trend = trendToggle.checked ? calculateTrend(points, measure) : null;
      trendLegend.hidden = trend === null;
      note.textContent = describeMissing(summaries, selection.countries);
      if (points.length === 0) {
        showNoData(plot);
        return;
      }
      const { svg, width } = startDrawing(plot, HEIGHT);
      const x = createGdpScale(points, width);
      const y = createMedalScale(d3.max(points, measure.read));
      addAxes(svg, x, y, measure);
      const isSelected = (point) => selection.countries.includes(point.country);
      // Selected countries come last, so no other point covers them.
      const drawingOrder = d3.sort(points, isSelected);
      addPoints(svg, drawingOrder, isSelected, x, (point) => y(measure.read(point)));
      if (trend !== null) {
        addTrendLine(svg, trend, points, x, y);
      }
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

  // Also logarithmic, but of 1 + value, so that countries with 0 medals have a place.
  // This is what scaleSymlog does.
  function createMedalScale(highest) {
    return d3.scaleSymlog()
      .domain([0, highest || 1])
      .nice()
      .range([HEIGHT - MARGIN.bottom, MARGIN.top]);
  }

  // Small values have too few of the round numbers, so there the usual ticks are used.
  function listValueTicks(y) {
    const [, highest] = y.domain();
    const ticks = VALUE_TICKS.filter((tick) => tick <= highest);
    return ticks.length < MIN_VALUE_TICKS ? undefined : ticks;
  }

  // The same logarithms as on the two axes, so the trend is a straight line there.
  function calculateTrend(points, measure) {
    return fitLine(points.map((point) => (
      [Math.log(point.gdpPerCapita), Math.log1p(measure.read(point))]
    )));
  }

  // From the logarithm back to medals. scaleSymlog mirrors its values around 0, so a
  // trend below 0 must be mirrored too, or the line would start at a wrong angle.
  function undoLogarithm(value) {
    return Math.sign(value) * Math.expm1(Math.abs(value));
  }

  // From the poorest to the richest country. Where the trend is below 0 medals or
  // above the chart, it is cut off.
  function addTrendLine(svg, { slope, intercept }, points, x, y) {
    const ends = d3.extent(points, (point) => point.gdpPerCapita);
    const [y1, y2] = ends.map((gdp) => y(undoLogarithm(intercept + slope * Math.log(gdp))));
    const [left, right] = x.range();
    const [bottom, top] = y.range();
    svg.append("clipPath")
      .attr("id", TREND_CLIP_ID)
      .append("rect")
      .attr("x", left)
      .attr("y", top)
      .attr("width", right - left)
      .attr("height", bottom - top);
    svg.append("g")
      .attr("clip-path", `url(#${TREND_CLIP_ID})`)
      .append("line")
      .attr("class", "trend-line")
      .attr("x1", x(ends[0]))
      .attr("x2", x(ends[1]))
      .attr("y1", y1)
      .attr("y2", y2);
  }

  function addAxes(svg, x, y, measure) {
    addValueAxis(svg, x, y, measure, listValueTicks(y));
    addTitle(svg, `${measure.title} (logaritemska os)`, TITLE_Y);

    const [lowest, highest] = x.domain();
    const ticks = GDP_TICKS.filter((tick) => tick >= lowest && tick <= highest);
    const axis = d3.axisBottom(x).tickValues(ticks).tickFormat(formatNumber);
    addBottomAxis(svg, axis, HEIGHT - MARGIN.bottom);
    const title = "BDP na prebivalca (tekoči ameriški dolarji, logaritemska os)";
    addTitle(svg, title, HEIGHT - LABEL_GAP)
      .attr("x", x.range()[1])
      .attr("text-anchor", "end");
  }

  Object.assign(App, { createScatter });
})();
