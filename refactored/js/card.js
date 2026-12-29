// Joins one chart with its control strip and its subtitle.
import { createControls } from "./controls.js";
import { describeSelection } from "./helpers.js";

export function createCard(chartId, createChart, files, store) {
  const card = document.getElementById(chartId);
  const subtitle = card.querySelector(".subtitle");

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

  const controls = createControls(card.querySelector(".controls"), files.data, actions);
  const chart = createChart(card, files, actions);

  store.addChart(chartId, (selection) => {
    subtitle.textContent = describeSelection(files.data, selection);
    controls.update(selection);
    chart.draw(selection);
  });
}
