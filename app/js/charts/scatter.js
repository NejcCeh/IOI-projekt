// Scatter plot: do rich countries win more medals?
(function () {
  const {
    MEDAL_MEASURES, data, addBottomAxis, addTitle, addValueAxis, compareWithGdp,
    countryNames, describeAbsent, fitLine, formatDecimal, formatNumber, hideTooltip,
    showNoData, showTooltip, startDrawing,
  } = App;

  const HEIGHT = 572;
  // At the top there is room for half of the largest circle.
  const MARGIN = { top: 44, right: 30, bottom: 52, left: 58 };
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
  // Circles by population. Below the smallest radius they could hardly be seen or clicked.
  const MIN_RADIUS = 3;
  const MAX_RADIUS = 40;
  const ONE_MILLION = 1_000_000;
  const LEGEND_MILLIONS = [10, 50, 200, 1000];

  function createScatter(parts, { colorOf, getSelection, toggleCountry }) {
    const { card, plot, note, measureSelect } = parts;
    const trendToggle = card.querySelector(".trend-toggle");
    const trendLegend = card.querySelector(".trend-legend");
    const sizeSelect = card.querySelector(".size-select");
    const sizeLegend = card.querySelector(".size-legend");

    // These switches belong to this chart only, like the one for the measure.
    trendToggle.addEventListener("change", () => draw(getSelection()));
    sizeSelect.addEventListener("change", () => draw(getSelection()));

    function draw(selection) {
      const measure = MEDAL_MEASURES[measureSelect.value];
      const summaries = compareWithGdp(data, selection);
      const points = summaries.filter((summary) => summary.gdpPerCapita !== null);
      const trend = trendToggle.checked ? calculateTrend(points, measure) : null;
      trendLegend.hidden = trend === null;
      const isByPopulation = sizeSelect.value === "population";
      sizeLegend.hidden = !isByPopulation || points.length === 0;
      note.textContent = describeMissing(summaries, selection.countries, isByPopulation);
      if (points.length === 0) {
        showNoData(plot);
        return;
      }
      const { svg, width } = startDrawing(plot, HEIGHT);
      const x = createGdpScale(points, width);
      const y = createMedalScale(d3.max(points, measure.read));
      addAxes(svg, x, y, measure);
      const isSelected = (point) => selection.countries.includes(point.country);
      const readY = (point) => y(measure.read(point));
      let readRadius = (point) => (isSelected(point) ? SELECTED_RADIUS : DOT_RADIUS);
      // Selected countries come last, so no other point covers them.
      let drawingOrder = d3.sort(points, isSelected);
      if (isByPopulation) {
        const radius = createRadiusScale(points);
        readRadius = (point) => radiusOf(point.population, radius);
        // The largest circles come first, so they never cover the small ones.
        drawingOrder = d3.sort(points, (point) => -point.population);
        updateSizeLegend(sizeLegend, radius);
      }
      addPoints(svg, drawingOrder, isSelected, x, readY, readRadius);
      if (trend !== null) {
        addTrendLine(svg, trend, points, x, y);
      }
      addNames(svg, points.filter(isSelected), x, readY, readRadius);
    }

    function addPoints(svg, points, isSelected, x, readY, readRadius) {
      svg.append("g")
        .selectAll("circle")
        .data(points)
        .join("circle")
        .attr("class", "point clickable")
        .classed("point-selected", isSelected)
        .attr("cx", (point) => x(point.gdpPerCapita))
        .attr("cy", readY)
        .attr("r", readRadius)
        .style("fill", (point) => (isSelected(point) ? colorOf(point.country) : null))
        .on("click", (event, point) => toggleCountry(point.country))
        .on("mousemove", (event, point) => showTooltip(event, describePoint(point)))
        .on("mouseleave", hideTooltip);
    }

    // Names point to the middle of the chart, so they are never cut off.
    function addNames(svg, points, x, readY, readRadius) {
      const middle = d3.mean(x.range());
      const isLeft = (point) => x(point.gdpPerCapita) < middle;
      const gap = (point) => readRadius(point) + LABEL_GAP;
      svg.append("g")
        .selectAll("text")
        .data(points)
        .join("text")
        .attr("class", "point-label")
        .attr("x", (point) => x(point.gdpPerCapita) + (isLeft(point) ? gap(point) : -gap(point)))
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
        `Povprečno število prebivalcev: ${formatNumber(point.population)}`,
        `Povprečni BDP na prebivalca: ${formatNumber(point.gdpPerCapita)} USD`,
        `Upoštevane igre: ${point.gamesWithGdp} od ${point.gamesCount}`,
      ];
    }

    function describeMissing(summaries, selectedCountries, isByPopulation) {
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
      // Without a population there is no GDP per capita either, so these have no place on
      // the axis. Here they are at least named.
      const withoutPopulation = summaries
        .filter((summary) => summary.gamesWithPopulation === 0)
        .map((summary) => summary.country);
      if (isByPopulation && withoutPopulation.length > 0) {
        const names = countryNames(data, withoutPopulation);
        messages.push(`Od teh so brez podatka o prebivalstvu: ${names}.`);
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

  // The square root makes the area, not the radius, proportional to the population.
  function createRadiusScale(points) {
    return d3.scaleSqrt()
      .domain([0, d3.max(points, (point) => point.population)])
      .range([0, MAX_RADIUS]);
  }

  function radiusOf(population, radius) {
    return Math.max(radius(population), MIN_RADIUS);
  }

  function updateSizeLegend(legend, radius) {
    const [, highest] = radius.domain();
    const smallest = radius.invert(MIN_RADIUS) / ONE_MILLION;
    const sizes = LEGEND_MILLIONS
      .filter((millions) => millions > smallest && millions * ONE_MILLION <= highest)
      .map((millions) => ({
        size: radius(millions * ONE_MILLION), text: `${formatNumber(millions)} mio.`,
      }));
    const keys = [{ size: MIN_RADIUS, text: `do ${formatDecimal(smallest)} mio.` }, ...sizes];
    const container = d3.select(legend);
    container.selectAll("*").remove();
    container.append("span").text("Površina kroga: povprečno število prebivalcev");
    const items = container.selectAll("span.size-item")
      .data(keys)
      .join("span")
      .attr("class", "size-item");
    // One pixel more on every side for the edge of the circle.
    items.append("svg")
      .attr("class", "size-key")
      .attr("width", ({ size }) => 2 * size + 2)
      .attr("height", ({ size }) => 2 * size + 2)
      .append("circle")
      .attr("class", "point")
      .attr("cx", ({ size }) => size + 1)
      .attr("cy", ({ size }) => size + 1)
      .attr("r", ({ size }) => size);
    items.append("span").text(({ text }) => text);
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
