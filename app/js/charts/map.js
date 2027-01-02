// Map: where are the successful countries?
(function () {
  const {
    MEDAL_MEASURES, data, world, chartWidth, createColorScale, describeMedals,
    formatDecimal, formatNumber, hideTooltip, medalColor, showNoData, showTooltip,
    startDrawing, sum, summarizeCountries, updateLegend,
  } = App;

  const HEIGHT_SHARE = 0.52;
  // On a wide page, the whole map should still fit on the screen.
  const MAX_HEIGHT = 660;
  const HATCH_ID = "hatch";
  const HATCH_SIZE = 6;

  function createMap(parts, { colorOf, toggleCountry }) {
    const { card, plot, note, measureSelect } = parts;
    const countryByCode = indexByCode(data.countries);

    function draw(selection) {
      const summaries = summarizeCountries(data, selection);
      const measure = MEDAL_MEASURES[measureSelect.value];
      const shapes = joinShapes(summaries, measure);
      const color = createColorScale(shapes.map((shape) => shape.value));
      updateLegend(card, color);
      note.textContent = describeMissing(summaries, shapes);
      if (summaries.length === 0) {
        showNoData(plot);
        return;
      }
      drawShapes(shapes, color, selection.countries);
    }

    function joinShapes(summaries, measure) {
      const summaryByCountry = new Map(summaries.map((summary) => [summary.country, summary]));
      return world.features.map((feature) => {
        const country = countryByCode.get(feature.properties.iso3);
        const summary = summaryByCountry.get(country);
        const value = summary === undefined ? null : measure.read(summary);
        return { feature, country, summary, value };
      });
    }

    function drawShapes(shapes, color, selectedCountries) {
      const height = Math.min(chartWidth(plot) * HEIGHT_SHARE, MAX_HEIGHT);
      const { svg, width } = startDrawing(plot, height);
      const projection = d3.geoNaturalEarth1().fitSize([width, height], { type: "Sphere" });
      const path = d3.geoPath(projection);
      addHatch(svg);
      svg.selectAll("path.country")
        .data(shapes)
        .join("path")
        .attr("class", "country")
        .classed("clickable", (shape) => shape.country !== undefined)
        .attr("d", (shape) => path(shape.feature))
        .attr("fill", (shape) => fillOf(shape.value, color))
        .on("click", (event, shape) => clickShape(shape))
        .on("mousemove", (event, shape) => showTooltip(event, describeShape(shape)))
        .on("mouseleave", hideTooltip);
      const isSelected = (shape) => selectedCountries.includes(shape.country);
      addOutlines(svg, shapes.filter(isSelected), path);
    }

    // A white line below the colored one keeps it visible on dark countries.
    function addOutlines(svg, selectedShapes, path) {
      const outlines = svg.selectAll("g.outline")
        .data(selectedShapes)
        .join("g")
        .attr("class", "outline");
      outlines.append("path")
        .attr("class", "outline-halo")
        .attr("d", (shape) => path(shape.feature));
      outlines.append("path")
        .attr("class", "outline-line")
        .attr("d", (shape) => path(shape.feature))
        .attr("stroke", (shape) => colorOf(shape.country));
    }

    function clickShape(shape) {
      if (shape.country !== undefined) {
        toggleCountry(shape.country);
      }
    }

    function describeShape({ country, summary }) {
      if (country === undefined) {
        return ["Ni v olimpijskih podatkih"];
      }
      const { name } = data.countries[country];
      if (summary === undefined) {
        return [name, "Ni nastopila na izbranih igrah"];
      }
      return [name, ...describeSummary(summary)];
    }

    return { draw };
  }

  function indexByCode(countries) {
    const entries = countries.map((country, position) => [country.iso3, position]);
    return new Map(entries.filter(([code]) => code !== null));
  }

  function describeSummary(summary) {
    const lines = [
      `Medalje: ${formatNumber(summary.total)}`,
      describeMedals(summary.medals),
    ];
    if (summary.medalsPerMillion === null) {
      return [...lines, "Medalje na milijon prebivalcev: ni podatka"];
    }
    return [
      ...lines,
      `Medalje na milijon prebivalcev: ${formatDecimal(summary.medalsPerMillion)}`,
      `Upoštevane igre: ${summary.gamesWithPopulation} od ${summary.gamesCount}`,
    ];
  }

  function fillOf(value, color) {
    return value === null ? `url(#${HATCH_ID})` : medalColor(value, color);
  }

  function addHatch(svg) {
    const pattern = svg.append("defs").append("pattern")
      .attr("id", HATCH_ID)
      .attr("width", HATCH_SIZE)
      .attr("height", HATCH_SIZE)
      .attr("patternUnits", "userSpaceOnUse")
      .attr("patternTransform", "rotate(45)");
    pattern.append("rect")
      .attr("class", "hatch-background")
      .attr("width", HATCH_SIZE)
      .attr("height", HATCH_SIZE);
    pattern.append("line")
      .attr("class", "hatch-line")
      .attr("y2", HATCH_SIZE);
  }

  // Historical states and very small countries have no shape on this map.
  function describeMissing(summaries, shapes) {
    const allMedals = sum(summaries.map((summary) => summary.total));
    const drawnMedals = sum(shapes.map((shape) => shape.summary?.total ?? 0));
    const missing = allMedals - drawnMedals;
    if (missing === 0) {
      return "";
    }
    return `Nekdanjih držav, posebnih ekip in zelo majhnih držav ni na zemljevidu. `
      + `Njihove medalje v tem izboru: ${formatNumber(missing)}.`;
  }

  Object.assign(App, { createMap });
})();
