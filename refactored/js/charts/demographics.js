// Demographics: who takes part? Age groups with men and women side by side.
(function () {
  const {
    data, addBottomAxis, addTitle, addValueAxis, buildDemographics, createValueScale,
    formatDecimal, formatNumber, hideTooltip, showNoData, showTooltip, startDrawing,
  } = App;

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

  function createDemographics({ card, plot, note }) {
    const womenShare = card.querySelector(".women-share");

    function draw(selection) {
      const { groups, total, women, unknownAge } = buildDemographics(data, selection);
      womenShare.textContent = describeWomenShare(women, total);
      note.textContent = describeCounting(unknownAge, selection.medal);
      // If no age is known, there is nothing to draw, but the share above still helps.
      if (total === unknownAge) {
        showNoData(plot);
        return;
      }
      const { svg, width } = startDrawing(plot, HEIGHT, MIN_WIDTH);
      const x = d3.scaleBand()
        .domain(groups.map((group) => group.label))
        .range([MARGIN.left, width - MARGIN.right])
        .padding(GROUP_PADDING);
      const highest = d3.max(groups, (group) => Math.max(group.men, group.women));
      const y = createValueScale(highest, HEIGHT - MARGIN.bottom, MARGIN.top);
      addAxes(svg, x, y);
      addBars(svg, groups, x, y);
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

  function describeCounting(unknownAge, medal) {
    const messages = [
      "Vsak športnik je štet enkrat, s starostjo na svojih prvih igrah v tem izboru.",
    ];
    if (unknownAge > 0) {
      messages.push(`Starost ni znana: ${formatNumber(unknownAge)}.`);
    }
    if (medal !== null) {
      messages.push("Vrsta medalje ne vpliva na ta graf.");
    }
    return messages.join(" ");
  }

  function addAxes(svg, x, y) {
    addValueAxis(svg, x, y, { format: formatNumber });
    addTitle(svg, "Število športnikov", TITLE_Y);
    addBottomAxis(svg, d3.axisBottom(x), HEIGHT - MARGIN.bottom);
    addTitle(svg, "Starost v letih", HEIGHT - VALUE_GAP)
      .attr("x", x.range()[1])
      .attr("text-anchor", "end");
  }

  function addBars(svg, groups, x, y) {
    const xInGroup = d3.scaleBand()
      .domain(SEXES.map((sex) => sex.key))
      .range([0, x.bandwidth()])
      .padding(BAR_PADDING);
    const groupElements = svg.append("g")
      .selectAll("g")
      .data(groups)
      .join("g")
      .attr("transform", (group) => `translate(${x(group.label)}, 0)`)
      .on("mousemove", (event, group) => showTooltip(event, describeGroup(group)))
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

  function describeGroup(group) {
    const counts = SEXES.map(({ key, name }) => `${name}: ${formatNumber(group[key])}`);
    return [`Starost: ${group.label}`, ...counts];
  }

  Object.assign(App, { createDemographics });
})();
