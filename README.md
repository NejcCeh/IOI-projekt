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

## Where to find things

`PLAN.md` explains the data rules and our decisions. The app is in `app/`:

- `prepare/`: Python code that makes the two data files
- `js/app.js`: the global object `App`, through which the files share functions
- `js/selection.js`: the shared selection
- `js/calculate.js`: all calculations
- `js/controls.js`: the filter bar
- `js/card.js`: joins a chart with its title and its switch
- `js/charts/`: one file per chart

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
