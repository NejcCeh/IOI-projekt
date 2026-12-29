// Heatmap: which sports is a country strong in, and when?
(function () {
  const {
    FIRST_YEAR, LAST_YEAR, SEASON_NAMES, data, buildHeatmap, createColorScale,
    describeMedals, formatNumber, hideTooltip, isGamesSelected, listShownSeasons,
    medalColor, showNoData, showTooltip, startDrawing, updateLegend,
  } = App;

  const LABEL_WIDTH = 220;
  const HEADER_HEIGHT = 62;
  const RIGHT_MARGIN = 26;
  const ROW_HEIGHT = 20;
  // Narrower cells could not hold a number with three digits.
  const MIN_CELL_WIDTH = 23;
  const CELL_PADDING = 0.06;
  const GAP = 8;
  const SEASON_LABEL_Y = 14;
  const YEAR_ANGLE = -45;
  // On colors darker than this (0 black, 100 white), white text is easier to read.
  const DARK_LIGHTNESS = 54;

  function createHeatmap(parts, { getSelection, select }) {
    const { card, plot, note } = parts;

    function draw(selection) {
      const allRows = buildHeatmap(data, selection);
      const rows = allRows.filter((row) => row.total > 0 || row.sport === selection.sport);
      const cells = rows.flatMap((row) => row.cells);
      const color = createColorScale(cells.map((cell) => cell.total));
      updateLegend(card, color);
      note.textContent = describeHidden(allRows.length - rows.length);
      if (rows.length === 0 || isSportMissing(rows, selection.sport)) {
        showNoData(plot);
        return;
      }
      const columns = listColumns(selection);
      const minWidth = LABEL_WIDTH + columns.length * MIN_CELL_WIDTH + RIGHT_MARGIN;
      const height = HEADER_HEIGHT + rows.length * ROW_HEIGHT;
      const { svg, width } = startDrawing(plot, height, minWidth);
      const x = d3.scaleBand()
        .domain(columns)
        .range([LABEL_WIDTH, width - RIGHT_MARGIN])
        .padding(CELL_PADDING);
      const y = d3.scaleBand()
        .domain(rows.map((row) => row.sport))
        .range([HEADER_HEIGHT, height])
        .padding(CELL_PADDING);
      addSeasonLabels(svg, columns, x, selection);
      addYearLabels(svg, columns, x, selection);
      addSportLabels(svg, rows, y, selection);
      addCells(svg, cells, x, y, color, selection);
      addRowOutline(svg, rows, x, y, selection);
    }

    // Positions in data.games: first all summer Games, then all winter Games.
    function listColumns(selection) {
      const gamesIndexes = d3.range(data.games.length);
      return listShownSeasons(selection).flatMap((season) => (
        gamesIndexes.filter((gamesIndex) => data.games[gamesIndex].season === season)
      ));
    }

    function isOutsidePeriod(gamesIndex, selection) {
      return !isGamesSelected(data.games[gamesIndex], selection);
    }

    // A season name above its first column, and a line where the season begins.
    function addSeasonLabels(svg, columns, x, selection) {
      const firstColumn = (season) => (
        columns.find((gamesIndex) => data.games[gamesIndex].season === season)
      );
      const groups = svg.selectAll("g.season")
        .data(listShownSeasons(selection))
        .join("g")
        .attr("class", "season")
        .attr("transform", (season) => `translate(${x(firstColumn(season))}, 0)`);
      groups.append("line")
        .attr("class", "season-line")
        .attr("y1", HEADER_HEIGHT)
        .attr("y2", svg.attr("height"));
      groups.append("text")
        .attr("class", "panel-title")
        .attr("x", GAP)
        .attr("y", SEASON_LABEL_Y)
        .text((season) => `${SEASON_NAMES[season]} igre`);
    }

    function addYearLabels(svg, columns, x, selection) {
      const turn = (gamesIndex) => {
        const left = x(gamesIndex) + x.bandwidth() / 2;
        return `translate(${left}, ${HEADER_HEIGHT - GAP / 2}) rotate(${YEAR_ANGLE})`;
      };
      svg.append("g")
        .selectAll("text")
        .data(columns)
        .join("text")
        .attr("class", "year-label")
        .classed("selected-label", (gamesIndex) => isOnlyGames(gamesIndex, selection))
        .classed("outside-period", (gamesIndex) => isOutsidePeriod(gamesIndex, selection))
        .attr("transform", turn)
        .text((gamesIndex) => data.games[gamesIndex].year)
        .on("click", (event, gamesIndex) => toggleGames(gamesIndex));
    }

    function addSportLabels(svg, rows, y, selection) {
      svg.append("g")
        .selectAll("text")
        .data(rows)
        .join("text")
        .attr("class", "sport-label")
        .classed("selected-label", (row) => row.sport === selection.sport)
        .attr("x", LABEL_WIDTH - GAP)
        .attr("y", (row) => y(row.sport) + y.bandwidth() / 2)
        .attr("text-anchor", "end")
        .attr("dominant-baseline", "central")
        .text((row) => data.sports[row.sport].name)
        .on("click", (event, row) => toggleSport(row.sport));
    }

    function addCells(svg, cells, x, y, color, selection) {
      const groups = svg.append("g")
        .selectAll("g")
        .data(cells)
        .join("g")
        .attr("class", "cell")
        .classed("outside-period", (cell) => isOutsidePeriod(cell.gamesIndex, selection))
        .attr("transform", (cell) => `translate(${x(cell.gamesIndex)}, ${y(cell.sport)})`)
        .on("mousemove", (event, cell) => showTooltip(event, describeCell(cell)))
        .on("mouseleave", hideTooltip);
      groups.append("rect")
        .attr("width", x.bandwidth())
        .attr("height", y.bandwidth())
        .attr("fill", (cell) => medalColor(cell.total, color));
      groups.filter((cell) => cell.total > 0)
        .append("text")
        .classed("on-dark", (cell) => d3.lab(color(cell.total)).l < DARK_LIGHTNESS)
        .attr("x", x.bandwidth() / 2)
        .attr("y", y.bandwidth() / 2)
        .text((cell) => cell.total);
    }

    function addRowOutline(svg, rows, x, y, selection) {
      const [left, right] = x.range();
      svg.append("g")
        .selectAll("rect")
        .data(rows.filter((row) => row.sport === selection.sport))
        .join("rect")
        .attr("class", "row-outline")
        .attr("x", left)
        .attr("y", (row) => y(row.sport))
        .attr("width", right - left)
        .attr("height", y.bandwidth());
    }

    function toggleSport(sport) {
      const isSelected = getSelection().sport === sport;
      select({ sport: isSelected ? null : sport });
    }

    function isOnlyGames(gamesIndex, { fromYear, toYear, season }) {
      const games = data.games[gamesIndex];
      return fromYear === games.year && toYear === games.year && season === games.season;
    }

    function toggleGames(gamesIndex) {
      if (isOnlyGames(gamesIndex, getSelection())) {
        select({ fromYear: FIRST_YEAR, toYear: LAST_YEAR, season: null });
        return;
      }
      const { year, season } = data.games[gamesIndex];
      select({ fromYear: year, toYear: year, season });
    }

    function describeCell(cell) {
      const { year, season } = data.games[cell.gamesIndex];
      return [
        `${data.sports[cell.sport].name}, ${SEASON_NAMES[season]} igre ${year}`,
        `Medalje: ${formatNumber(cell.total)}`,
        describeMedals(cell.medals),
      ];
    }

    return { draw };
  }

  // True if the selected sport was never held in this season, such as judo in winter.
  function isSportMissing(rows, sport) {
    return sport !== null && !rows.some((row) => row.sport === sport);
  }

  function describeHidden(hiddenCount) {
    if (hiddenCount === 0) {
      return "";
    }
    return `Športi brez medalj v tem izboru niso prikazani: ${hiddenCount}.`;
  }

  Object.assign(App, { createHeatmap });
})();
