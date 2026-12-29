// Time chart: how do success and wealth develop? Two panels share one time axis.
(function () {
  const {
    FIRST_YEAR, LAST_YEAR, MEDAL_MEASURES, SEASON_NAMES, data, addBottomAxis, addTitle,
    addValueAxis, buildTimeline, countryNames, createValueScale, formatNumber, hideTooltip,
    listShownSeasons, showNoData, showTooltip, startDrawing,
  } = App;

  const MARGIN = { left: 58, right: 16 };
  const UPPER = { top: 28, height: 180 };
  const LOWER = { top: 252, height: 110 };
  const AXIS_HEIGHT = 28;
  const CHART_BOTTOM = LOWER.top + LOWER.height;
  // The dots of the first and the last Games need some room, and so does the
  // shaded period: a single year must be wide enough to see.
  const YEAR_MARGIN = 1;
  const YEAR_TICKS = [1900, 1920, 1940, 1960, 1980, 2000];
  const DOT_RADIUS = 3;
  const TITLE_OFFSET = 12;
  const TOTAL_COLOR = "#397b5d";

  const MEASURES = {
    ...MEDAL_MEASURES,
    athletes: {
      title: "Število športnikov",
      read: (point) => point.athletes,
      format: formatNumber,
    },
  };

  const GDP_MEASURE = {
    title: "BDP na prebivalca (tekoči ameriški dolarji)",
    read: (point) => point.gdpPerCapita,
    format: formatNumber,
  };

  function createTimeline(parts, { colorOf, getSelection, select }) {
    const { plot, note, measureSelect } = parts;

    function draw(selection) {
      const measure = MEASURES[measureSelect.value];
      const series = buildTimeline(data, selection);
      note.textContent = describeLimits(selection, series);
      if (series.every(({ points }) => points.length === 0)) {
        showNoData(plot);
        return;
      }
      const lines = createLines(series, selection);
      const { svg, width } = startDrawing(plot, CHART_BOTTOM + AXIS_HEIGHT);
      const x = d3.scaleLinear()
        .domain([FIRST_YEAR - YEAR_MARGIN, LAST_YEAR + YEAR_MARGIN])
        .range([MARGIN.left, width - MARGIN.right]);
      addYearAxis(svg, x);
      drawPanel(svg, UPPER, measure, lines, x);
      drawPanel(svg, LOWER, GDP_MEASURE, lines, x);
      addPeriodBrush(svg, x, selection);
      addYearTooltip(svg, x, lines, measure);
    }

    // One line per country and season. Summer and winter are never joined.
    function createLines(series, selection) {
      const shownSeasons = listShownSeasons(selection);
      return series.flatMap(({ country, points }) => {
        const pointByGames = new Map(points.map((point) => [point.gamesIndex, point]));
        return shownSeasons.map((season) => ({
          country,
          name: country === null ? "Vse države" : data.countries[country].name,
          color: country === null ? TOTAL_COLOR : colorOf(country),
          season,
          points: listPoints(season, pointByGames),
        }));
      });
    }

    // All Games of a season in order. Where the country was absent, the point is
    // null, so the line has a gap there.
    function listPoints(season, pointByGames) {
      const points = [];
      data.games.forEach((games, gamesIndex) => {
        if (games.season === season) {
          const point = pointByGames.get(gamesIndex);
          points.push(point === undefined ? null : { ...point, year: games.year });
        }
      });
      return points;
    }

    function addPeriodBrush(svg, x, selection) {
      const brush = d3.brushX()
        .extent([[MARGIN.left, UPPER.top], [x.range()[1], CHART_BOTTOM]])
        .on("end", (event) => finishBrush(event, x));
      const group = svg.append("g").attr("class", "brush").call(brush);
      const { fromYear, toYear } = selection;
      if (fromYear !== FIRST_YEAR || toYear !== LAST_YEAR) {
        brush.move(group, [x(fromYear - YEAR_MARGIN), x(toYear + YEAR_MARGIN)]);
      }
    }

    function finishBrush(event, x) {
      // Without a source event it was our own code that moved the brush.
      if (!event.sourceEvent) {
        return;
      }
      if (event.selection === null) {
        select({ fromYear: FIRST_YEAR, toYear: LAST_YEAR });
        return;
      }
      const [start, end] = event.selection.map(x.invert);
      const years = findYears(start, end);
      if (years.length === 0) {
        // No Games in the dragged range: show the old period again.
        draw(getSelection());
        return;
      }
      select({ fromYear: years[0], toYear: years[years.length - 1] });
    }

    // The years with Games of the shown season between two positions on the axis.
    function findYears(start, end) {
      const { season } = getSelection();
      return data.games
        .filter((games) => season === null || games.season === season)
        .map((games) => games.year)
        .filter((year) => year >= start && year <= end);
    }

    function describeLimits(selection, series) {
      const messages = [];
      if (measureSelect.value === "athletes" && selection.medal !== null) {
        messages.push("Vrsta medalje ne vpliva na število športnikov.");
      }
      const withoutGdp = series
        .filter(({ country, points }) => country !== null && isGdpMissing(points))
        .map(({ country }) => country);
      if (withoutGdp.length > 0) {
        messages.push(`Ni podatkov o BDP: ${countryNames(data, withoutGdp)}.`);
      }
      return messages.join(" ");
    }

    return { draw };
  }

  function isGdpMissing(points) {
    return points.length > 0 && points.every((point) => point.gdpPerCapita === null);
  }

  function readValues(line, measure) {
    return line.points.map((point) => (point === null ? null : measure.read(point)));
  }

  function addYearAxis(svg, x) {
    const axis = d3.axisBottom(x).tickValues(YEAR_TICKS).tickFormat(d3.format("d"));
    addBottomAxis(svg, axis, CHART_BOTTOM);
  }

  function drawPanel(svg, { top, height }, measure, lines, x) {
    addTitle(svg, measure.title, top - TITLE_OFFSET);
    const highest = d3.max(lines.flatMap((line) => readValues(line, measure)));
    if (highest === undefined) {
      addPanelMessage(svg, top + height / 2, lines, x);
      return;
    }
    const y = createValueScale(highest, top + height, top);
    addValueAxis(svg, x, y, measure);
    for (const line of lines) {
      drawLine(svg, line, measure, x, y);
    }
  }

  function addPanelMessage(svg, y, lines, x) {
    const isTotal = lines[0].country === null;
    svg.append("text")
      .attr("class", "panel-message")
      .attr("x", d3.mean(x.range()))
      .attr("y", y)
      .attr("text-anchor", "middle")
      .text(isTotal ? "Za ta prikaz izberite državo." : "Za ta izbor ni podatkov.");
  }

  function drawLine(svg, line, measure, x, y) {
    const hasValue = (point) => point !== null && measure.read(point) !== null;
    const path = d3.line()
      .defined(hasValue)
      .x((point) => x(point.year))
      .y((point) => y(measure.read(point)));
    svg.append("path")
      .attr("class", `series-line ${line.season}-line`)
      .attr("stroke", line.color)
      .attr("d", path(line.points));
    svg.append("g")
      .attr("fill", line.color)
      .selectAll("circle")
      .data(line.points.filter(hasValue))
      .join("circle")
      .attr("cx", (point) => x(point.year))
      .attr("cy", (point) => y(measure.read(point)))
      .attr("r", DOT_RADIUS);
  }

  // The pointer only has to be near a year, not exactly on a dot.
  function addYearTooltip(svg, x, lines, measure) {
    const points = lines.flatMap((line) => line.points).filter((point) => point !== null);
    const guide = svg.append("line")
      .attr("class", "guide-line")
      .attr("y1", UPPER.top)
      .attr("y2", CHART_BOTTOM)
      .attr("visibility", "hidden");

    function hide() {
      guide.attr("visibility", "hidden");
      hideTooltip();
    }

    svg.on("mousemove", (event) => {
      const [pointerX] = d3.pointer(event, svg.node());
      const [left, right] = x.range();
      if (pointerX < left || pointerX > right) {
        hide();
        return;
      }
      const nearest = d3.least(points, (point) => Math.abs(x(point.year) - pointerX));
      guide
        .attr("x1", x(nearest.year))
        .attr("x2", x(nearest.year))
        .attr("visibility", "visible");
      showTooltip(event, describeYear(nearest.year, lines, measure));
    });
    svg.on("mouseleave", hide);
  }

  function describeYear(year, lines, measure) {
    const descriptions = [`${year} – ${measure.title}`];
    for (const line of lines) {
      const point = line.points.find((other) => other !== null && other.year === year);
      if (point !== undefined) {
        const value = formatValue(point, measure);
        const gdp = formatValue(point, GDP_MEASURE);
        descriptions.push(
          `${line.name}, ${SEASON_NAMES[line.season]} igre: ${value} (BDP na prebivalca: ${gdp})`,
        );
      }
    }
    return descriptions;
  }

  function formatValue(point, measure) {
    const value = measure.read(point);
    return value === null ? "ni podatka" : measure.format(value);
  }

  Object.assign(App, { createTimeline });
})();
