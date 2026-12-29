// Joins one chart with its card: the title, the switch and the place to draw.
(function () {
  const { data, describeSelection } = App;

  function createCard(chartId, createChart, store) {
    const card = document.getElementById(chartId);
    const subtitle = card.querySelector(".subtitle");
    // The parts of the card a chart works with. Some charts have no switch.
    const parts = {
      card,
      plot: card.querySelector(".plot"),
      note: card.querySelector(".note"),
      measureSelect: card.querySelector(".measure"),
    };
    const chart = createChart(parts, store);

    // The switch belongs to this chart only, so the other charts are not redrawn.
    if (parts.measureSelect !== null) {
      parts.measureSelect.addEventListener("change", () => {
        chart.draw(store.getSelection());
      });
    }

    store.addDrawFunction((selection) => {
      subtitle.textContent = describeSelection(data, selection);
      chart.draw(selection);
    });
  }

  Object.assign(App, { createCard });
})();
