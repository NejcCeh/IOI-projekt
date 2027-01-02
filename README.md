# Olympic Games in data, 1896-2016

A web page with six charts about Olympic medals, athletes and the wealth of countries. It was made for a university course on data visualization. The page itself is in Slovenian.

| Chart | Question |
|---|---|
| Map | Where are the successful countries? |
| Ranking | Which countries, continents or athletes won the most medals? |
| Time chart | How do medals, athletes and GDP per capita change over time? |
| Scatter plot | Do richer countries win more medals? |
| Heatmap | In which sports and at which Games did countries win medals? |
| Demographics | How old are the athletes, and how many are women? |

## Open the page

Double-click `app/index.html`. The page needs no server, no installation and no internet connection, only a browser from about 2024 or newer.

## Use the page

All charts share one selection. Change it in the bar at the top, or click on a chart:

- a country on the map, in the ranking or in the scatter plot (up to 5 countries)
- a year or a sport in the heatmap
- drag over the time chart to choose a period

The bar always shows the current selection, and "Ponastavi" clears it. The switches inside a chart change only that chart.

## Prepare the data

The page only needs `app/data/data.js` and `app/data/world.js`, and both are already here. Run the preparation only after changing the raw data or one of the tables below. We used Python 3.13 and pandas 3.0. From this folder:

```
pip install pandas pytest
python app/prepare/main.py
```

It reads the raw files in this folder (`data/` and `countries.geojson`) and these hand-made tables in `app/data/`:

| Table | Content |
|---|---|
| `noc_table.csv` | Slovenian name, ISO code and continent of every Olympic team |
| `sports_table.csv` | Slovenian names of sports |
| `missing_results.csv` | results of Bjørn Dæhlie, who is missing from the Kaggle file |
| `name_fixes.csv` | repaired athlete names, each with its source |
| `event_exceptions.csv` | events where the team medal rule needs an exception |

## Run the tests

From this folder. The second command needs Node.js (we used version 22) and nothing else.

```
python -m pytest app/prepare
node --test app/js/calculate.test.js
```

The first command checks the prepared data, for example against published medal tables. The second checks the calculations in the browser.

## Project files

### Main folder

| File | Purpose |
|---|---|
| `README.md` | This overview: how to open, prepare and test the project. |
| `PLAN.md` | The project plan: data rules, design decisions and the usability test. |
| `.gitignore` | Keeps the temporary files of Python and pytest out of Git. |
| `countries.geojson` | Raw country shapes from Natural Earth, the source of `world.js`. |
| `data/athlete_events.csv` | Raw Olympic results from Kaggle, one row per athlete and event. |
| `data/API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv` | Raw GDP per country and year from the World Bank. |
| `data/API_SP.POP.TOTL_DS2_en_csv_v2_66.csv` | Raw population per country and year from the World Bank. |
| `projectSpec/specification.pdf` | The course instructions for the project. |
| `projectSpec/proposal.pdf` | Our project proposal. |

### The page: `app/`

| File | Purpose |
|---|---|
| `index.html` | The page itself: filter bar, six chart cards and their switches. It loads all scripts in the right order. |
| `styles.css` | The look of the page: layout, colors, legends and small screens. |
| `lib/d3.min.js` | The D3 library, version 7, which draws the charts. Not our code. |

### Page data: `app/data/`

| File | Made | Purpose |
|---|---|---|
| `data.js` | by `main.py` | All results, medals, GDP and population that the page uses. Do not edit it by hand. |
| `world.js` | by `main.py` | Country shapes with one country code each. Do not edit it by hand. |
| `noc_table.csv` | by hand | Slovenian name, ISO code and continent of every Olympic team, and whether it is historical. |
| `sports_table.csv` | by hand | The Slovenian name of every sport. |
| `missing_results.csv` | by hand | 15 results of Bjørn Dæhlie, who is missing from the Kaggle file. |
| `name_fixes.csv` | by hand | 27 athlete names with their lost letters restored, each with its source. |
| `event_exceptions.csv` | by hand | Three events where the team medal rule needs an exception. |

The page does not load the hand-made tables. `main.py` reads them and includes their content in `data.js`.

### Page code: `app/js/`

| File | Purpose |
|---|---|
| `app.js` | Creates the global object `App`, through which the files share functions and data. |
| `selection.js` | Holds the selection shared by all charts and gives every selected country its color. |
| `calculate.js` | All calculations, for example medal totals, medals per million and the trend line. It draws nothing. |
| `helpers.js` | Shared helpers: number formats, axes, tooltip and the message for missing data. |
| `colorscale.js` | The color scale and its legend for the map and the heatmap. |
| `controls.js` | The filter bar: shows and changes the shared selection. |
| `card.js` | Joins a chart with its card: title, note and switch. |
| `main.js` | Starts the page: creates the filter bar and the six charts. |
| `charts/map.js` | World map colored by medals or medals per million people. |
| `charts/ranking.js` | Bar chart of the best countries, continents or athletes. |
| `charts/timeline.js` | Medals or athletes over time above GDP per capita. Dragging selects a period. |
| `charts/scatter.js` | GDP per capita against medals on logarithmic axes, with an optional trend line and circles sized by population. |
| `charts/heatmap.js` | Medals per sport and Games. Clicking a year or a sport selects it. |
| `charts/demographics.js` | Age groups of men and women, and the share of women. |
| `calculate.test.js` | **Test only.** Checks `calculate.js` with small made-up data. |

### Data preparation: `app/prepare/`

| File | Purpose |
|---|---|
| `main.py` | Runs the whole preparation and creates `data.js` and `world.js`. |
| `load.py` | Reads the raw files, adds the missing results, repairs names and leaves out the 1906 Games and Art Competitions. |
| `medals.py` | Counts medals per country and per athlete, so that a team medal counts once for a country. |
| `economy.py` | Adds GDP and population to every country at every Games. |
| `tables.py` | Arranges everything in the compact format of `data.js`. |
| `world_map.py` | Keeps only the shape and one reliable code of every country. |
| `write.py` | Writes the data as a JavaScript file, so the page works without a server. |
| `test_output.py` | **Test only.** Checks `data.js` and `world.js` against the raw files and published medal tables. |

## Data sources

- Olympic results: [120 years of Olympic history](https://www.kaggle.com/datasets/heesoo37/120-years-of-olympic-history-athletes-and-results), Kaggle
- GDP in current US dollars: [World Bank, NY.GDP.MKTP.CD](https://data.worldbank.org/indicator/NY.GDP.MKTP.CD)
- Population: [World Bank, SP.POP.TOTL](https://data.worldbank.org/indicator/SP.POP.TOTL)
- Country shapes: [Natural Earth, 1:110m](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/)
- Repaired names and missing results: [Olympedia](https://www.olympedia.org); one name from Slovenian Wikipedia
- Charts are drawn with [D3](https://d3js.org) version 7, stored in `app/lib/`

## Known limitations

**Medals**
- The data ends in 2016. Medals follow the Kaggle file, so later doping decisions are only partly included.
- The 1906 Games and Art Competitions are left out.
- A team medal counts once for the country, but once for each member in the athletes ranking.
- Historical states (for example the Soviet Union) are separate, as they competed. They are not on the map or in the scatter plot.
- The file counts the joint German team of 1956-1964 as Germany and the Russian Empire as Russia.

**Economy**
- GDP and population start in 1960, and for many countries later. Most of Eastern Europe has GDP only from about 1990.
- GDP is not corrected for inflation, so amounts from different years are hard to compare.
- There is no GDP for historical states, Taiwan, the Cook Islands, North Korea and the British Virgin Islands.
- Medals per million people use only Games for which the needed value is known. The map needs only population, the scatter plot also needs GDP, so the two can show different values for the same country.

**Names and map**
- The Kaggle file lost all special letters. We repaired the Slovenian medalists and the athletes in the overall, summer and winter top 10. Other names can still be wrong, for example in the ranking of a single sport.
- Slovenian names of countries and sports are our own work, without an official source.
- The map leaves out 37 small countries. They can be chosen in the controls.
- Continents are geographic: Turkey and Georgia are in Asia, Russia is in Europe.

**Athletes**
- The age of 5,609 athletes is unknown.
- An athlete at several Games counts once, with the age at the first Games in the selection.

**Page**
- Tested in Chrome, Edge and Firefox on a computer, not in Safari and not on a real phone.
- On phones the filter bar does not stay visible while scrolling.
