(function () {
  "use strict";

  const data = window.OLYMPICS_DATA;
  if (!data || !Array.isArray(data.editions) || data.editions.length === 0) {
    const message = document.createElement("p");
    message.className = "chart-empty";
    message.textContent = "Podatkov ni mogoče naložiti. Preveri datoteko olympics-data.js.";
    document.querySelector("main").prepend(message);
    throw new Error("Missing Olympic summary data.");
  }

  const numberFormat = new Intl.NumberFormat("sl-SI");
  const seasonFilter = document.getElementById("season-filter");
  const yearFilter = document.getElementById("year-filter");
  const colors = {
    green: "#397b5d",
    greenLight: "#91b59a",
    gold: "#d49b32",
    silver: "#9da9a6",
    bronze: "#b86f4d",
    grid: "#e8ede8",
    text: "#718078",
    ink: "#26352d",
    blue: "#789eb0"
  };
  const svgNS = "http://www.w3.org/2000/svg";

  document.getElementById("hero-first-year").textContent = data.source.firstYear;
  document.getElementById("hero-last-year").textContent = data.source.lastYear;

  function makeSvg(container, width, height) {
    container.replaceChildren();
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "presentation");
    container.appendChild(svg);
    return svg;
  }

  function element(parent, name, attributes, text) {
    const node = document.createElementNS(svgNS, name);
    Object.entries(attributes || {}).forEach(([key, value]) => {
      node.setAttribute(key, value);
    });
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function showEmpty(container, message) {
    container.replaceChildren();
    const empty = document.createElement("div");
    empty.className = "chart-empty";
    empty.textContent = message;
    container.appendChild(empty);
  }

  function label(svg, x, y, text, options) {
    const attrs = {
      x,
      y,
      fill: (options && options.fill) || colors.text,
      "font-size": (options && options.size) || 10,
      "font-family": "DM Sans, Segoe UI, sans-serif",
      "text-anchor": (options && options.anchor) || "middle"
    };
    if (options && options.weight) attrs["font-weight"] = options.weight;
    return element(svg, "text", attrs, text);
  }

  function line(svg, x1, y1, x2, y2, stroke, width) {
    return element(svg, "line", {
      x1, y1, x2, y2,
      stroke: stroke || colors.grid,
      "stroke-width": width || 1
    });
  }

  function currentEditions() {
    const season = seasonFilter.value;
    const year = yearFilter.value;
    return data.editions.filter((edition) => (
      (season === "All" || edition.season === season)
      && (year === "All" || String(edition.year) === year)
    ));
  }

  function seasonEditions() {
    const season = seasonFilter.value;
    return data.editions.filter((edition) => (
      season === "All" || edition.season === season
    ));
  }

  function fillYearOptions() {
    const selected = yearFilter.value;
    const season = seasonFilter.value;
    const years = [...new Set(data.editions
      .filter((edition) => season === "All" || edition.season === season)
      .map((edition) => edition.year))].sort((a, b) => a - b);
    yearFilter.replaceChildren(new Option("Vsa leta", "All"));
    years.forEach((year) => yearFilter.add(new Option(String(year), String(year))));
    yearFilter.value = years.includes(Number(selected)) ? selected : "All";
  }

  function aggregate(editions) {
    const summary = {
      participants: 0,
      medalistEntries: 0,
      sports: new Set(),
      countries: new Set(),
      men: 0,
      women: 0,
      ageGroups: data.ageGroups.map(() => 0),
      countryAwards: new Map(),
      sportAwards: new Map()
    };
    editions.forEach((edition) => {
      summary.participants += edition.participants;
      summary.medalistEntries += edition.medalistEntries;
      summary.men += edition.men;
      summary.women += edition.women;
      edition.countries.forEach((country) => {
        summary.countries.add(country.name);
        const total = summary.countryAwards.get(country.name) || {
          name: country.name, gold: 0, silver: 0, bronze: 0, total: 0
        };
        total.gold += country.gold;
        total.silver += country.silver;
        total.bronze += country.bronze;
        total.total += country.total;
        summary.countryAwards.set(country.name, total);
      });
      edition.sports.forEach((sport) => {
        summary.sports.add(sport.name);
        summary.sportAwards.set(
          sport.name,
          (summary.sportAwards.get(sport.name) || 0) + sport.total
        );
      });
      edition.ageGroups.forEach((count, index) => {
        summary.ageGroups[index] += count;
      });
    });
    return summary;
  }

  function drawParticipation(container, editions, selectedYear) {
    const rows = [...editions].sort((a, b) => a.year - b.year);
    if (!rows.length) return showEmpty(container, "Za izbrano sezono ni podatkov.");
    const years = [...new Set(rows.map((edition) => edition.year))].sort((a, b) => a - b);
    const seasons = [...new Set(rows.map((edition) => edition.season))];
    const width = 760;
    const height = 250;
    const margin = { top: 18, right: 18, bottom: 34, left: 48 };
    const svg = makeSvg(container, width, height);
    const max = Math.max(...rows.map((edition) => edition.participants));
    const step = Math.ceil(max / 4 / 1000) * 1000 || 1000;
    const ceiling = Math.ceil(max / step) * step;
    const x = (year) => margin.left + years.indexOf(year) * (width - margin.left - margin.right) / Math.max(1, years.length - 1);
    const y = (value) => height - margin.bottom - value / ceiling * (height - margin.top - margin.bottom);

    for (let tick = 0; tick <= ceiling; tick += step) {
      const position = y(tick);
      line(svg, margin.left, position, width - margin.right, position);
      label(svg, margin.left - 8, position + 3, numberFormat.format(tick), { anchor: "end", size: 9 });
    }
    const seasonColors = { Summer: colors.green, Winter: colors.blue };
    seasons.forEach((season, seasonIndex) => {
      const seasonRows = rows.filter((edition) => edition.season === season);
      const points = seasonRows.map((edition) => `${x(edition.year)},${y(edition.participants)}`).join(" ");
      element(svg, "polyline", {
        points,
        fill: "none",
        stroke: seasonColors[season],
        "stroke-width": 2.5,
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      });
      seasonRows.forEach((edition) => {
        const isSelected = selectedYear !== "All" && edition.year === Number(selectedYear);
        const circle = element(svg, "circle", {
          cx: x(edition.year),
          cy: y(edition.participants),
          r: isSelected ? 5 : 2.8,
          fill: isSelected ? colors.gold : seasonColors[season],
          stroke: "#fff",
          "stroke-width": isSelected ? 2 : 1
        });
        element(circle, "title", {}, `${edition.year} ${season === "Summer" ? "poletne" : "zimske"} igre: ${numberFormat.format(edition.participants)} športnikov`);
      });
      if (seasons.length > 1) {
        const legendX = width - margin.right - (seasons.length - seasonIndex) * 92;
        element(svg, "circle", { cx: legendX, cy: 12, r: 4, fill: seasonColors[season] });
        label(svg, legendX + 8, 15, season === "Summer" ? "Poletne" : "Zimske", {
          anchor: "start", size: 9
        });
      }
    });
    const interval = Math.max(1, Math.ceil(years.length / 7));
    years.forEach((year, index) => {
      if (index % interval === 0 || index === years.length - 1) {
        label(svg, x(year), height - 11, String(year), { size: 9 });
      }
    });
  }

  function drawGender(container, summary) {
    const total = summary.men + summary.women;
    if (!total) return showEmpty(container, "Za izbrani izbor ni podatkov o spolu.");
    const width = 360;
    const height = 240;
    const svg = makeSvg(container, width, height);
    const cx = 180;
    const cy = 115;
    const radius = 73;
    const womenPercent = summary.women / total * 100;
    const menPercent = 100 - womenPercent;
    element(svg, "circle", {
      cx, cy, r: radius, fill: "none", stroke: colors.greenLight,
      "stroke-width": 22, pathLength: 100
    });
    const womenArc = element(svg, "circle", {
      cx, cy, r: radius, fill: "none", stroke: colors.green,
      "stroke-width": 22, pathLength: 100,
      "stroke-dasharray": `${womenPercent} ${100 - womenPercent}`,
      transform: `rotate(-90 ${cx} ${cy})`
    });
    element(womenArc, "title", {}, `${womenPercent.toFixed(1)} % športnic`);
    label(svg, cx, cy - 3, `${womenPercent.toFixed(1)} %`, {
      fill: colors.ink, size: 22, weight: 700
    });
    label(svg, cx, cy + 17, "športnic", { size: 10 });
    element(svg, "circle", { cx: 64, cy: 218, r: 5, fill: colors.greenLight });
    label(svg, 76, 222, `Športniki ${numberFormat.format(summary.men)} · ${menPercent.toFixed(1)} %`, {
      anchor: "start", size: 10
    });
    element(svg, "circle", { cx: 220, cy: 218, r: 5, fill: colors.green });
    label(svg, 232, 222, `Športnice ${numberFormat.format(summary.women)}`, {
      anchor: "start", size: 10
    });
  }

  function drawCountries(container, summary) {
    const rows = [...summary.countryAwards.values()]
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .slice(0, 10);
    if (!rows.length) return showEmpty(container, "V izbranem obdobju ni zabeleženih medalj.");
    const width = 520;
    const rowHeight = 22;
    const height = 28 + rows.length * rowHeight;
    const margin = { left: 124, right: 38, top: 9 };
    const svg = makeSvg(container, width, height);
    const max = Math.max(...rows.map((row) => row.total));
    const plotWidth = width - margin.left - margin.right;
    const scale = plotWidth / max;
    rows.forEach((country, index) => {
      const y = margin.top + index * rowHeight;
      label(svg, margin.left - 9, y + 12, country.name, { anchor: "end", size: 9 });
      let x = margin.left;
      [
        ["gold", colors.gold],
        ["silver", colors.silver],
        ["bronze", colors.bronze]
      ].forEach(([key, color]) => {
        const barWidth = country[key] * scale;
        if (barWidth > 0) {
          const rect = element(svg, "rect", {
            x, y: y + 2, width: barWidth, height: 12, rx: 2, fill: color
          });
          element(rect, "title", {}, `${country.name}: ${country[key]} ${key === "gold" ? "zlatih" : key === "silver" ? "srebrnih" : "bronastih"}`);
          x += barWidth;
        }
      });
      label(svg, width - margin.right + 8, y + 12, numberFormat.format(country.total), {
        anchor: "start", size: 9, fill: colors.ink, weight: 600
      });
    });
  }

  function drawSports(container, summary) {
    const rows = [...summary.sportAwards.entries()]
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .slice(0, 10);
    if (!rows.length) return showEmpty(container, "V izbranem obdobju ni podatkov o športih.");
    const width = 520;
    const height = 250;
    const margin = { top: 12, right: 14, bottom: 47, left: 38 };
    const svg = makeSvg(container, width, height);
    const max = Math.max(...rows.map((row) => row.total));
    const plotHeight = height - margin.top - margin.bottom;
    const plotWidth = width - margin.left - margin.right;
    const slot = plotWidth / rows.length;
    const barWidth = Math.min(28, slot * .58);
    const tick = Math.ceil(max / 4 / 100) * 100 || 1;
    const ceiling = Math.ceil(max / tick) * tick;
    for (let value = 0; value <= ceiling; value += tick) {
      const y = margin.top + plotHeight - value / ceiling * plotHeight;
      line(svg, margin.left, y, width - margin.right, y);
      label(svg, margin.left - 6, y + 3, numberFormat.format(value), { anchor: "end", size: 9 });
    }
    rows.forEach((sport, index) => {
      const x = margin.left + index * slot + (slot - barWidth) / 2;
      const barHeight = sport.total / ceiling * plotHeight;
      const rect = element(svg, "rect", {
        x, y: margin.top + plotHeight - barHeight, width: barWidth, height: barHeight,
        rx: 3, fill: index === 0 ? colors.green : colors.greenLight
      });
      element(rect, "title", {}, `${sport.name}: ${numberFormat.format(sport.total)} medaljnih dosežkov`);
      const text = label(svg, x + barWidth / 2, height - margin.bottom + 14, sport.name, { size: 8 });
      text.setAttribute("transform", `rotate(-35 ${x + barWidth / 2} ${height - margin.bottom + 14})`);
      text.setAttribute("text-anchor", "end");
    });
  }

  function drawAges(container, summary) {
    const total = summary.ageGroups.reduce((sum, value) => sum + value, 0);
    if (!total) return showEmpty(container, "Za izbrani izbor ni podatkov o starosti.");
    const width = 520;
    const height = 240;
    const margin = { top: 18, right: 12, bottom: 34, left: 45 };
    const svg = makeSvg(container, width, height);
    const max = Math.max(...summary.ageGroups);
    const plotHeight = height - margin.top - margin.bottom;
    const plotWidth = width - margin.left - margin.right;
    const slot = plotWidth / summary.ageGroups.length;
    const ceiling = Math.ceil(max / 10000) * 10000 || max;
    for (let value = 0; value <= ceiling; value += ceiling / 4) {
      const y = margin.top + plotHeight - value / ceiling * plotHeight;
      line(svg, margin.left, y, width - margin.right, y);
      label(svg, margin.left - 6, y + 3, numberFormat.format(Math.round(value)), { anchor: "end", size: 9 });
    }
    summary.ageGroups.forEach((count, index) => {
      const barWidth = slot * .62;
      const x = margin.left + index * slot + (slot - barWidth) / 2;
      const barHeight = count / ceiling * plotHeight;
      const rect = element(svg, "rect", {
        x, y: margin.top + plotHeight - barHeight, width: barWidth, height: barHeight,
        rx: 3, fill: index === 2 || index === 3 ? colors.green : colors.greenLight
      });
      element(rect, "title", {}, `${data.ageGroups[index]} let: ${numberFormat.format(count)} zapisov`);
      label(svg, x + barWidth / 2, height - 11, data.ageGroups[index], { size: 9 });
    });
  }

  function drawGdp(container, editions, year) {
    if (!editions.length) return showEmpty(container, "Za izbrano leto ni olimpijskih podatkov.");
    const availableGdpYears = editions
      .filter((item) => item.gdpPoints.length)
      .map((item) => item.year);
    const referenceYear = year === "All"
      ? Math.max(...availableGdpYears)
      : Number(year);
    if (!Number.isFinite(referenceYear)) {
      return showEmpty(container, "Za izbrano sezono ni povezanih podatkov o BDP.");
    }
    const referenceEditions = editions.filter((item) => item.year === referenceYear);
    const pointsByCountry = new Map();
    referenceEditions.forEach((edition) => {
      edition.gdpPoints.forEach((point) => {
        const current = pointsByCountry.get(point.name) || {
          name: point.name, gdp: point.gdp, medals: 0
        };
        current.medals += point.medals;
        pointsByCountry.set(point.name, current);
      });
    });
    if (!pointsByCountry.size) {
      return showEmpty(container, "Za to olimpijsko leto ni dovolj povezanih podatkov o BDP.");
    }
    const rows = [...pointsByCountry.values()].filter((point) => point.gdp > 0);
    if (!rows.length) return showEmpty(container, "Za to olimpijsko leto ni dovolj povezanih podatkov o BDP.");
    const width = 760;
    const height = 270;
    const margin = { top: 18, right: 20, bottom: 42, left: 54 };
    const svg = makeSvg(container, width, height);
    const minLog = Math.floor(Math.min(...rows.map((point) => Math.log10(point.gdp))));
    const maxLog = Math.ceil(Math.max(...rows.map((point) => Math.log10(point.gdp))));
    const maxMedals = Math.max(...rows.map((point) => point.medals));
    const x = (gdp) => margin.left + (Math.log10(gdp) - minLog) / Math.max(1, maxLog - minLog) * (width - margin.left - margin.right);
    const y = (medals) => height - margin.bottom - medals / maxMedals * (height - margin.top - margin.bottom);

    for (let power = minLog; power <= maxLog; power += 1) {
      const position = margin.left + (power - minLog) / Math.max(1, maxLog - minLog) * (width - margin.left - margin.right);
      line(svg, position, margin.top, position, height - margin.bottom);
      label(svg, position, height - 19, power >= 9 ? `$${Math.round(10 ** (power - 9))}B` : `$${(10 ** power / 1e6).toFixed(0)}M`, { size: 9 });
    }
    for (let tick = 0; tick <= maxMedals; tick += Math.max(1, Math.ceil(maxMedals / 4))) {
      const position = y(tick);
      line(svg, margin.left, position, width - margin.right, position);
      label(svg, margin.left - 8, position + 3, String(tick), { anchor: "end", size: 9 });
    }
    label(svg, (margin.left + width - margin.right) / 2, height - 2, "BDP države (tekoči USD, logaritemska lestvica)", { size: 9 });
    label(svg, 13, (height - margin.bottom) / 2, "Medalje", { size: 9 });

    const leaders = [...rows].sort((a, b) => b.medals - a.medals).slice(0, 5);
    rows.forEach((point) => {
      const isLeader = leaders.includes(point);
      const circle = element(svg, "circle", {
        cx: x(point.gdp), cy: y(point.medals), r: isLeader ? 4.5 : 3.2,
        fill: isLeader ? colors.green : colors.blue, opacity: isLeader ? .9 : .65
      });
      element(circle, "title", {}, `${point.name}: ${numberFormat.format(point.medals)} medaljnih dosežkov · BDP ${numberFormat.format(Math.round(point.gdp))} USD`);
      if (isLeader) {
        label(svg, x(point.gdp) + 7, y(point.medals) - 7, point.name, {
          anchor: "start", fill: colors.ink, size: 9, weight: 600
        });
      }
    });
    const note = document.createElement("p");
    note.className = "chart-footnote";
    note.textContent = `Izdaja ${referenceYear} · ${rows.length} držav z razpoložljivimi podatki o BDP${year === "All" ? " (zadnja razpoložljiva izdaja)" : ""}.`;
    container.appendChild(note);
  }

  function render() {
    const selected = currentEditions();
    const trend = seasonEditions();
    const summary = aggregate(selected);
    const year = yearFilter.value;
    const seasonText = seasonFilter.value === "Summer"
      ? "poletnih"
      : seasonFilter.value === "Winter" ? "zimskih" : "";
    const seasonName = seasonFilter.value === "Summer"
      ? "Poletne"
      : seasonFilter.value === "Winter" ? "Zimske" : "";

    document.getElementById("filter-summary").textContent = year === "All"
      ? `Prikaz: ${numberFormat.format(selected.length)}${seasonText ? ` ${seasonText}` : ""} olimpijskih izdaj`
      : `Prikaz: ${seasonName ? `${seasonName} olimpijske igre · ` : ""}${year}`;
    document.getElementById("stat-participants").textContent = numberFormat.format(summary.participants);
    document.getElementById("stat-medalists").textContent = numberFormat.format(summary.medalistEntries);
    document.getElementById("stat-sports").textContent = numberFormat.format(summary.sports.size);
    document.getElementById("stat-countries").textContent = numberFormat.format(summary.countries.size);

    drawParticipation(document.getElementById("participation-chart"), trend, year);
    drawGender(document.getElementById("gender-chart"), summary);
    drawCountries(document.getElementById("country-chart"), summary);
    drawSports(document.getElementById("sport-chart"), summary);
    drawAges(document.getElementById("age-chart"), summary);
    drawGdp(document.getElementById("gdp-chart"), selected, year);
  }

  seasonFilter.addEventListener("change", () => {
    fillYearOptions();
    render();
  });
  yearFilter.addEventListener("change", render);

  fillYearOptions();
  render();
})();
