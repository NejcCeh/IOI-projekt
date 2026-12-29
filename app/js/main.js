// Starts the page.
(function () {
  const {
    createCard, createControls, createDemographics, createHeatmap, createMap, createRanking,
    createScatter, createStore, createTimeline, showLimitMessage,
  } = App;

  const store = createStore(showLimitMessage);

  createControls(store);
  createCard("map", createMap, store);
  createCard("ranking", createRanking, store);
  createCard("timeline", createTimeline, store);
  createCard("scatter", createScatter, store);
  createCard("demographics", createDemographics, store);
  createCard("heatmap", createHeatmap, store);

  window.addEventListener("resize", store.drawAll);
})();
