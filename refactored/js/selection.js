// The selection: what the user is looking at. All charts share it.
(function () {
  // The message in index.html names this number too.
  const MAX_COUNTRIES = 5;
  const FIRST_YEAR = 1896;
  const LAST_YEAR = 2016;

  // null means "no filter". Countries and sport are positions in the data lists.
  const EMPTY_SELECTION = {
    countries: [],
    sport: null,
    fromYear: FIRST_YEAR,
    toYear: LAST_YEAR,
    season: null,
    medal: null,
  };

  // One color for every country that can be selected. Chosen by calculation: they stay
  // apart with red-green color blindness and are not close to gold, silver or bronze.
  const COUNTRY_COLORS = ["#127d9d", "#b21f41", "#1d0caa", "#1a1a1a", "#c846f8"];

  function createStore(showLimitMessage) {
    const drawFunctions = [];
    const colors = new Map();
    let selection = EMPTY_SELECTION;

    function getSelection() {
      return selection;
    }

    function drawAll() {
      for (const draw of drawFunctions) {
        draw(selection);
      }
    }

    function addDrawFunction(draw) {
      drawFunctions.push(draw);
      draw(selection);
    }

    // Every change of the selection goes through here.
    function select(change) {
      selection = { ...selection, ...change };
      updateColors(colors, selection.countries);
      drawAll();
    }

    function toggleCountry(country) {
      const { countries } = selection;
      if (countries.includes(country)) {
        select({ countries: countries.filter((other) => other !== country) });
      } else if (countries.length === MAX_COUNTRIES) {
        showLimitMessage();
      } else {
        select({ countries: [...countries, country] });
      }
    }

    function colorOf(country) {
      return colors.get(country);
    }

    return { addDrawFunction, colorOf, drawAll, getSelection, select, toggleCountry };
  }

  // A country keeps its color in all charts while it is selected.
  function updateColors(colors, countries) {
    for (const country of colors.keys()) {
      if (!countries.includes(country)) {
        colors.delete(country);
      }
    }
    for (const country of countries) {
      if (!colors.has(country)) {
        const used = [...colors.values()];
        colors.set(country, COUNTRY_COLORS.find((color) => !used.includes(color)));
      }
    }
  }

  Object.assign(App, { FIRST_YEAR, LAST_YEAR, EMPTY_SELECTION, createStore });
})();
