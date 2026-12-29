import { createCard } from "./card.js";
import { createDemographics } from "./charts/demographics.js";
import { createHeatmap } from "./charts/heatmap.js";
import { createMap } from "./charts/map.js";
import { createRanking } from "./charts/ranking.js";
import { createScatter } from "./charts/scatter.js";
import { createTimeline } from "./charts/timeline.js";
import { loadFiles } from "./load.js";
import { createStore, isLinkedMode } from "./selection.js";
import { showLoadError, showPage } from "./status.js";

async function start() {
  const files = await loadFiles();
  const store = createStore(isLinkedMode());
  showPage();

  createCard("map", createMap, files, store);
  createCard("ranking", createRanking, files, store);
  createCard("timeline", createTimeline, files, store);
  createCard("scatter", createScatter, files, store);
  createCard("heatmap", createHeatmap, files, store);
  createCard("demographics", createDemographics, files, store);

  window.addEventListener("resize", store.drawAll);
}

start().catch(showLoadError);
