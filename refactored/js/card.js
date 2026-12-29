// Joins one chart with its control strip and its subtitle.
import { createControls } from "./controls.js";
import { describeSelection } from "./helpers.js";

export function createCard(chartId, createChart, files, store) {
  const card = document.getElementById(chartId);
  const subtitle = card.querySelector(".subtitle");
  // Demographics shows everyone who took part, so the medal type means nothing there.
  const usesMedalType = chartId !== "demographics";
  // The parts of the card a chart works with. Some charts have no switch.
  const parts = {
    card,
    plot: card.querySelector(".plot"),
    note: card.querySelector(".note"),
    measureSelect: card.querySelector(".measure"),
  };

  // A chart can only change the selection through these actions.
  const actions = {
    getSelection: () => store.getSelection(chartId),
    select: (change) => store.select(chartId, change),
    toggleCountry,
    colorOf: store.colorOf,
  };

  function toggleCountry(country) {
    const isChanged = store.toggleCountry(chartId, country);
    if (!isChanged) {
      controls.showLimitMessage();
    }
  }

  const strip = card.querySelector(".controls");
  const controls = createControls(strip, files.data, actions, usesMedalType);
  const chart = createChart(parts, files, actions);

  // The switch belongs to one chart only, so it never spreads to other charts.
  if (parts.measureSelect !== null) {
    parts.measureSelect.addEventListener("change", () => {
      chart.draw(store.getSelection(chartId));
    });
  }

  store.addChart(chartId, (selection) => {
    subtitle.textContent = describeSelection(files.data, selection, usesMedalType);
    controls.update(selection);
    chart.draw(selection);
  });
}
