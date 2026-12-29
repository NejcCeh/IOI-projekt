// The color scale for numbers of medals and its legend, used by map and heatmap.
(function () {
  const { formatDecimal } = App;

  const ZERO_COLOR = "#f3e3b3";
  const LOW_COLOR = "#cfe0ea";
  const HIGH_COLOR = "#143c56";
  const LEGEND_STEPS = 10;

  // The square root keeps differences visible between small numbers of medals.
  function createColorScale(values) {
    const highest = d3.max(values);
    return d3.scaleSequentialSqrt(d3.interpolate(LOW_COLOR, HIGH_COLOR))
      .domain([0, highest || 1]);
  }

  // No medals is a result of its own, so it does not look like "very few".
  function medalColor(value, color) {
    return value === 0 ? ZERO_COLOR : color(value);
  }

  function updateLegend(card, color) {
    const [, highest] = color.domain();
    const steps = d3.range(0, LEGEND_STEPS + 1).map((step) => (highest * step) / LEGEND_STEPS);
    const colors = steps.map((value) => color(value));
    card.querySelector(".legend-scale").style.background =
      `linear-gradient(to right, ${colors.join(", ")})`;
    card.querySelector(".legend-middle").textContent = formatDecimal(highest / 2);
    card.querySelector(".legend-highest").textContent = formatDecimal(highest);
    card.querySelector(".legend-zero").style.background = ZERO_COLOR;
  }

  Object.assign(App, { createColorScale, medalColor, updateLegend });
})();
