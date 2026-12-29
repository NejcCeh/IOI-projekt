// The control strip. Every chart gets the same one, in both modes. Only demographics
// has no medal control.
import { MEDAL_NAMES, SEASON_NAMES } from "./helpers.js";
import { EMPTY_SELECTION, MAX_COUNTRIES } from "./selection.js";

// A <select> can only hold text, so "no filter" is an empty text.
const ALL = "";

export function createControls(strip, data, actions, usesMedalType) {
  const { getSelection, select } = actions;
  const years = [...new Set(data.games.map((games) => games.year))];
  const yearOptions = years.map((year) => ({ value: year, text: year }));

  const country = addSelect(strip, "Države", listByName(data.countries, "dodaj …"));
  const sport = addSelect(strip, "Šport", listByName(data.sports, "vsi"));
  const fromYear = addSelect(strip, "Od leta", yearOptions);
  const toYear = addSelect(strip, "Do leta", yearOptions);
  const season = addSelect(strip, "Sezona", listSeasons());
  const medal = addSelect(strip, "Medalje", listMedals());
  // The select stays in memory, so the code below needs no special case.
  if (!usesMedalType) {
    medal.parentElement.remove();
  }
  const reset = addButton(strip, "Ponastavi", "reset");
  const chips = document.createElement("div");
  chips.className = "chips";
  const limitMessage = document.createElement("p");
  limitMessage.className = "limit-message";
  limitMessage.setAttribute("role", "status");
  limitMessage.textContent = `Izberete lahko največ ${MAX_COUNTRIES} držav. Najprej eno odstranite.`;
  strip.append(chips, limitMessage);

  country.addEventListener("change", () => {
    actions.toggleCountry(Number(country.value));
    country.value = ALL;
  });
  sport.addEventListener("change", () => select({ sport: readNumber(sport) }));
  medal.addEventListener("change", () => select({ medal: readNumber(medal) }));
  season.addEventListener("change", () => select({ season: season.value || null }));
  reset.addEventListener("click", () => select(EMPTY_SELECTION));

  // "From" can never be later than "to": the other end moves along.
  fromYear.addEventListener("change", () => {
    const from = Number(fromYear.value);
    select({ fromYear: from, toYear: Math.max(from, getSelection().toYear) });
  });
  toYear.addEventListener("change", () => {
    const to = Number(toYear.value);
    select({ fromYear: Math.min(to, getSelection().fromYear), toYear: to });
  });

  function update(selection) {
    limitMessage.hidden = true;
    sport.value = selection.sport ?? ALL;
    fromYear.value = selection.fromYear;
    toYear.value = selection.toYear;
    season.value = selection.season ?? ALL;
    medal.value = selection.medal ?? ALL;
    updateChips(chips, data, selection.countries, actions);
  }

  function showLimitMessage() {
    limitMessage.hidden = false;
  }

  return { update, showLimitMessage };
}

// One chip per selected country; a click removes the country.
function updateChips(chips, data, countries, { colorOf, toggleCountry }) {
  chips.replaceChildren();
  for (const country of countries) {
    const chip = addButton(chips, `${data.countries[country].name} ×`, "chip");
    chip.style.borderColor = colorOf(country);
    chip.title = "Odstrani državo";
    chip.addEventListener("click", () => toggleCountry(country));
  }
}

function listByName(items, firstText) {
  const options = items.map((item, position) => ({ value: position, text: item.name }));
  options.sort((first, second) => first.text.localeCompare(second.text, "sl"));
  return [{ value: ALL, text: firstText }, ...options];
}

function listSeasons() {
  const seasons = Object.entries(SEASON_NAMES);
  const options = seasons.map(([value, text]) => ({ value, text }));
  return [{ value: ALL, text: "obe" }, ...options];
}

function listMedals() {
  const options = MEDAL_NAMES.map((text, position) => ({ value: position, text }));
  return [{ value: ALL, text: "vse" }, ...options];
}

function readNumber(select) {
  return select.value === ALL ? null : Number(select.value);
}

function addSelect(strip, labelText, options) {
  const label = document.createElement("label");
  const select = document.createElement("select");
  for (const { value, text } of options) {
    select.add(new Option(text, value));
  }
  label.append(labelText, select);
  strip.append(label);
  return select;
}

function addButton(parent, text, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  parent.append(button);
  return button;
}
