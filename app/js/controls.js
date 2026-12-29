// The filter bar at the top of the page: it shows and changes the shared selection.
(function () {
  const { EMPTY_SELECTION, data } = App;

  // A <select> can only hold text, so "no filter" is an empty text.
  const ALL = "";

  const country = document.getElementById("country");
  const sport = document.getElementById("sport");
  const fromYear = document.getElementById("from-year");
  const toYear = document.getElementById("to-year");
  const season = document.getElementById("season");
  const medal = document.getElementById("medal");
  const reset = document.getElementById("reset");
  const chips = document.getElementById("chips");
  const limitMessage = document.getElementById("limit-message");

  function createControls(store) {
    addNames(country, data.countries);
    addNames(sport, data.sports);
    addYears(fromYear, data.games);
    addYears(toYear, data.games);
    listenToFilters(store);
    store.addDrawFunction((selection) => {
      showSelection(selection);
      showChips(selection.countries, store);
    });
  }

  function showLimitMessage() {
    limitMessage.hidden = false;
  }

  function listenToFilters({ getSelection, select, toggleCountry }) {
    country.addEventListener("change", () => {
      toggleCountry(Number(country.value));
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
  }

  function showSelection(selection) {
    limitMessage.hidden = true;
    sport.value = selection.sport ?? ALL;
    // The box is too narrow for the longest names of sports.
    sport.title = sport.selectedOptions[0].text;
    fromYear.value = selection.fromYear;
    toYear.value = selection.toYear;
    season.value = selection.season ?? ALL;
    medal.value = selection.medal ?? ALL;
  }

  // One chip per selected country; a click removes the country.
  function showChips(countries, { colorOf, toggleCountry }) {
    chips.replaceChildren();
    for (const position of countries) {
      const { name } = data.countries[position];
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = `× ${name}`;
      chip.title = `Odstrani: ${name}`;
      chip.style.borderColor = colorOf(position);
      chip.addEventListener("click", () => toggleCountry(position));
      chips.append(chip);
    }
  }

  function addNames(select, items) {
    const options = items.map((item, position) => new Option(item.name, position));
    options.sort((first, second) => first.text.localeCompare(second.text, "sl"));
    select.append(...options);
  }

  // Some years had summer and winter Games, but the list shows every year once.
  function addYears(select, allGames) {
    const years = new Set(allGames.map((games) => games.year));
    for (const year of years) {
      select.add(new Option(year));
    }
  }

  function readNumber(select) {
    return select.value === ALL ? null : Number(select.value);
  }

  Object.assign(App, { createControls, showLimitMessage });
})();
