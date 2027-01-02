# PLAN: rewrite of the Olympic data visualization

**Status: approved on 29 December 2026.** The decisions are in section 10. We build one step at a time (section 9), on the branch `refactor`, in the folder `app/` (called `refactored/` until the clean-up).

**Changed after step 6:** we simplified the app. Unlinked mode is gone, one filter bar replaces the six control strips, and the page opens without a server. Sections 3 to 7 and 10 describe the current app.

**Old files.** The old app, its scripts and the raw files that nothing uses (`noc_regions.csv`, the country metadata) were deleted. Sections 1 and 2 still mention them. They are in Git under the tag `before-cleanup`.

**How to read this.** Numbers come from scripts run on the files in `data/` on 29 December 2026, unless a source is named. "Unverified" marks what we could not check. "Games" means one edition, for example 2016 Summer.

**Course facts** (`projectSpec/specification.pdf`): report 20 %, code 15 %, presentation 10 %, proposal 5 %, optional video +2 % bonus. Report due 8 January 2027, defenses 12-13 January, slides 14 January, presentations 15 January, code 17 January. Late work loses 25 % per day. The report needs an evaluation (section 7).

**First finding: the repository contains two different data pipelines.**
- The app loads `olympics-data.js` (5.3 MB), which was made by an older version of the script (commit `8658ffa`).
- The current `prepare_data.py` writes `olympics-data.json` (7.1 MB) with a different structure. The app never loads it.
- The two treat historical countries differently: the old file merges the USSR into Russia, the new one keeps them apart.
- `prepare_data_clean.py` differs from `prepare_data.py` only in the name of its output file.

So some problems below exist only in what the user sees, and others only in the newer script.

---

## 1. Proposal check

| Promise in the proposal | Status | Evidence in the current code | Decision |
|---|---|---|---|
| World map | Partly | `drawMap` (`app.js:332`) works, but France and Norway are always grey. With "all years" it silently shows only the last Games | Build again |
| Time charts | Partly | `drawParticipation` (`:115`), `countryTimeline` (`:496`). The first ignores country and sport | Build as one chart |
| Heatmap | Done, too complex | `drawMatrix` (`:399`), sport x Games, with 5 extra controls | Keep, simplify |
| Demographic charts | Partly | `drawGender` (`:138`), `drawAges` (`:191`). Both ignore country and sport because the data is missing | Build as one chart |
| Comparing countries | Partly | Four small charts for up to 5 countries (`:496-590`) | Merge into the shared charts |
| **Comparing continents** | **Missing** | No continent anywhere in the code or data | **Build** (switch in the ranking chart) |
| **Comparing athletes** | **Missing** | No athlete names in the output data | **Build** (same switch) |
| Selecting a country | Partly | A click updates the map and the four country charts only. The scatter plot, heatmap, gender and age charts do not react | Build |
| Selecting a sport | Partly | Affects the scatter plot and the map only | Build |
| **Selecting a time period** | **Missing** | Only one year or all years (`year-filter`, slider) | **Build** (from-to) |
| GDP per capita vs medals | Partly | `drawGdp` (`:247`). One Games only; default is total GDP, not per capita | Build again |
| Medals per million people | Partly | An option in the scatter plot and map, one Games only | Keep, for any period |
| Economic development and success over time | Partly | Two separate charts, only for selected countries (`:496`, `:540`) | Build as two panels with one time axis |
| Development of the Games over time | Partly | Number of athletes per Games | Keep as a measure in the time chart |
| All charts linked | Partly | See section 3 | **Build first, this is our contribution** |
| Test linked against unlinked | Not possible yet | In `?baseline=1` the map and all 4 country charts are empty (checked in a browser) | Built, then removed to keep the app simple. The tasks are a usability test instead |

---

## 2. Data analysis

### 2.1 Raw files

| File | Rows x columns | Years | Missing values | Exact duplicate rows |
|---|---|---|---|---|
| `athlete_events.csv` | 271,116 x 15 | 1896-2016, 51 Games (29 summer incl. 1906, 22 winter) | Age 3.5 %, Height 22.2 %, Weight 23.2 %, Medal 85.3 % (means "no medal") | 1,385 (1,315 are Art Competitions; 11 have a medal) |
| `noc_regions.csv` | 230 x 3 | - | `region` 3 (ROT, TUV, UNK); `notes` 209 | 0 |
| GDP (`API_NY.GDP.MKTP.CD...`) | 266 x 71 | 1960-2025 | 17.9 % of cells for real countries | 0 |
| Population (`API_SP.POP.TOTL...`) | 266 x 71 | 1960-2025 | 0.2 % of cells for real countries | 0 |
| Country metadata (2 files) | 265 x 6 each | - | 48 rows have no region: they are groups such as "World", not countries | 0 |
| `countries.geojson` | 177 shapes, 168 properties each | - | `ISO_A3` is "-99" for 5 shapes | not checked |

Columns:
- `athlete_events.csv`: ID, Name, Sex, Age, Height, Weight, Team, NOC, Games, Year, Season, City, Sport, Event, Medal. It has 135,571 athletes, 230 NOC codes, 66 sports and 765 events.
- `noc_regions.csv`: NOC, region, notes.
- GDP and population: Country Name, Country Code, Indicator Name, Indicator Code, one column per year, and an empty last column.
- Metadata: Country Code, Region, IncomeGroup, SpecialNotes, TableName, and an empty last column.
- GeoJSON: we need only a country code, the continent and the shape.

### 2.2 How well the files join

After removing Art Competitions and the 1906 Games (see 2.4) there are 227 NOCs: 206 current countries or territories and 21 historical or special teams.

| Check, with a correct code table | Result |
|---|---|
| Current NOCs without population | 2: Taiwan (TPE) and Cook Islands (COK). The World Bank does not list them |
| Current NOCs without any GDP up to 2016 | 4: Taiwan, Cook Islands, North Korea, British Virgin Islands |
| Current NOCs without a map shape | 37, all small (Singapore, Hong Kong, Malta, Bahrain, Grenada, Liechtenstein...). The 1:110m map leaves them out |
| Country-Games since 1960 with GDP | 2,790 of 3,112 (90 %). 214 have no GDP value, 108 are historical teams |
| Country-Games before 1960 with GDP | 0 of 691 |

GDP often starts later than 1960: Hungary 1968, Bulgaria 1980, Romania 1987, Russia 1988, Poland, Czechia, Slovenia and Croatia 1990. **Economic charts for Eastern Europe are therefore only meaningful from about 1992.** We must say this in the report.

### 2.3 The suspected problems

| Problem | Verified? | Proposed fix |
|---|---|---|
| Tied athletes from one country count as one medal | **Yes.** USA 1984: 82 instead of 83 golds. USA 2000: 36-24-31 instead of 37-24-32. 25 such cases since 1948 and 17 before | Decide per **event**, not per result: is this a team event? See 2.5 |
| Iran, Saint Lucia, Micronesia fail the name match | **Yes**, and also Nauru, Palestine, Puerto Rico, Somalia and British Virgin Islands in the current script | Join on codes only, using one table `noc_table.csv` (section 5) |
| Turkey, Ivory Coast, Curacao, Sao Tome have no ISO code | **Yes in the file the app uses.** The current script already fixes these four | Same table |
| Empty regions merged into one unnamed country | **Yes in the file the app uses** (Tuvalu, refugee team and "Unknown" share the name `""`) | Same table: every NOC has a name |
| France and Norway have `ISO_A3 = "-99"` | **Yes**, also N. Cyprus, Somaliland and Kosovo. The test `ISO_A3 \|\| ADM0_A3` (`app.js:380`) never reaches the second value, because "-99" is not empty | Use `ISO_A3_EH`, then `ADM0_A3`; map Kosovo to `XKX` |
| GDP and population start in 1960 | **Yes** | No estimates. Economic measures show "ni podatkov" before 1960; other measures still work |
| Historical states treated inconsistently | **Yes.** In the app, Russia has 103 medals in 1960 (the USSR's), while the GDP data leaves the USSR out | One rule, see 2.4 |
| Summing participants counts athletes repeatedly | **Yes.** Sum over Games 187,452; different athletes 135,571 (38 % too many). The page calls the sum "različni športniki" | Count distinct athlete IDs in the browser (section 5) |

### 2.4 Rules we recommend

1. **Historical states: count every team as it competed.** The USSR, Yugoslavia, Czechoslovakia, East and West Germany are separate entries, never added to a modern country.
   - They appear in the ranking, time chart, heatmap and demographics.
   - They are not drawn on the map or in the scatter plot. A note below each says how many medals are not shown. Historical and special teams hold 2,392 of 18,598 medals (13 %).
   - Why: dividing Soviet medals by Russia's population gives a wrong number. This rule needs no exceptions.
   - Only real code changes of the same country are joined (MAL to MAS, SIN to SGP).
   - South Vietnam (VNM) and the Netherlands Antilles (AHO) count as historical.
   - Limits: the file codes the joint German team of 1956-64 as GER and the Russian Empire as RUS. We keep that and mention it.
2. **Leave out Art Competitions and the 1906 Games.** This leaves 50 Games, 65 sports and 133,180 athletes (with Dæhlie).
   - 1906: the IOC decided in 1949 to no longer recognize these Games ([Wikipedia](https://en.wikipedia.org/wiki/1906_Intercalated_Games)).
   - Art: our topic is sport. **Do not say that the IOC never counts these medals.** They were removed from the official national counts in 1952, but since at least June 2021 the IOC includes them again ([Wikipedia](https://en.wikipedia.org/wiki/Art_competitions_at_the_Summer_Olympics)). So our totals for 1912-1948 can differ from today's IOC tables.
3. **Medals follow the Kaggle file, not today's official table.** Later doping decisions are only partly included. Example: China 2008 is 51-21-28 in our data; [Olympedia](https://www.olympedia.org/editions/53) now says 48-22-30.

### 2.5 Problems nobody had listed yet

- **2008 team dressage is counted three times.** `Team` holds the horse names there, so Germany gets 3 golds instead of 1 (18 instead of 16 in total). The Netherlands and Denmark are affected too. Fix: one medal per country for this event.
- **Bjørn Dæhlie is missing from the Kaggle file.** This costs Norway 6 golds and 3 silvers in individual races:

  | Games | Our file (G-S-B) | Published |
  |---|---|---|
  | 1992 Winter | 7-5-5 | 9-6-5 |
  | 1994 Winter | 8-10-5 | 10-11-5 |
  | 1998 Winter | 8-9-5 | 10-10-5 |

  Fix: `missing_results.csv` holds all 15 of his races, copied from [Olympedia](https://www.olympedia.org/athletes/85378). His career total is then 8-4-0. The three relay medals do not change Norway's totals, because a team medal counts once. We found him because gold medals were missing; other missing athletes without medals would not be noticed.
- **Names have lost their special letters.** The file has no non-ASCII character at all: "Iztok Čop" is "Iztok op", "Janica Kostelić" is "Janica Kosteli". This cannot be repaired automatically. Fixed by hand in `name_fixes.csv`, each with a source: all 20 damaged names of Slovenian medalists, and all damaged names in the overall, summer and winter top 10 with ties (Bjørndalen, Bjørgen, Aamodt, Groß, Wüst), plus Alsgaard and Grøttumsbraaten. State the rest as a limitation. Two spellings differ between sources: we use Sara Isaković (Slovenian Wikipedia; Olympedia writes Isakovič) and Sadik Mujkič (Olympedia and Slovenian Wikipedia; English Wikipedia writes Mujkić).
- **Clicking a country does not mark it in the scatter plot.** The code prepares `highlightPoints` but never calls it on selection. Colors appear only after moving the mouse over a point.
- **The scatter plot legend shows "above/below trend"**, but nothing draws these.

**The new medal rule.** For each event name, look at all its medal results in history. If most of them have more than one athlete, it is a team event: one medal per team. Otherwise it is an individual event: one medal per athlete. Checked on 733 events: it fixes all tie cases since 1948. Two sailing events from 1900 and the 2008 dressage event need a manual exception (`event_exceptions.csv`).

---

## 3. Linking matrix

One rule explains almost every cell: **a chart filters by a selection, unless that selection is one of its own axes or marks. Then it highlights, so the context stays visible.**

Each cell shows *now -> planned*. "Period" is a from-to range of years.

| Chart | Country | Sport | Period | Season | Medal type |
|---|---|---|---|---|---|
| **Map** | highlight -> **highlight**: other countries stay for comparison | filter -> **filter**: color shows medals in that sport | last or one Games -> **filter**: sums the period | filter -> **filter** | only if a sport is chosen -> **filter** |
| **Ranking** | nothing -> **highlight**: selected countries are added even outside the top 10. In "athletes" view: **filter** | nothing -> **filter** | one year -> **filter** | filter -> **filter** | nothing -> **filter** |
| **Time chart** | separate chart -> **filter**: one line per selected country, otherwise the total | nothing -> **filter** | nothing -> **highlight**: time is its axis, so the range is shaded | filter -> **filter** | nothing -> **filter** |
| **GDP scatter plot** | only on hover -> **highlight**: the cloud is the comparison | filter -> **filter** | last or one Games -> **filter** | filter -> **filter** | filter -> **filter** |
| **Heatmap** (sport x Games) | own dropdown only -> **filter** | nothing -> **highlight**: sport is its row | removes columns -> **highlight**: Games are its columns | filter -> **filter** | nothing -> **filter** |
| **Demographics** | nothing -> **filter** | nothing -> **filter** | one year -> **filter** | filter -> **filter** | nothing -> **not applicable**: it describes all participants, not medal winners |

- GDP and population do not depend on sport or medal type. In the time chart, the GDP panel reacts only to country and period (and shows only years with Games of the chosen season).
- A country selection holds up to 5 countries, each with a fixed color in all charts.
- If the selected sport was never held at the selected Games (judo in winter), the charts show "Za ta izbor ni podatkov" instead of 0 medals. The time chart and the heatmap do not filter by period, so they still show the other years.
- With several countries selected, the heatmap and demographics show their **sum**, and the title names the countries.

---

## 4. Charts to keep

Six charts, instead of 12 now.

| Chart | Question | Data | Interactions |
|---|---|---|---|
| 1. **Map** | Where are the successful countries? | medals, population | Click selects a country. Switch: medals / per million |
| 2. **Ranking** (bars, gold-silver-bronze) | Who is best? | medals, athlete medals | Switch: countries / continents / athletes. Click on a country selects it |
| 3. **Time chart** (two panels, one time axis) | How do success and wealth develop? | medals, participants, economy | Drag to select a period. Switch: medals / per million / athletes. Lower panel: GDP per capita |
| 4. **Scatter plot** | Do rich countries win more? | medals, economy | Click selects a country. Switches: medals / per million, trend line on / off, circles of equal size / by population (area, average over the same Games as GDP). Both axes are logarithmic; the medal axis uses log(1 + y), so 0 medals stay visible. The trend line is a linear regression on these logarithms, over all shown countries. Selected countries show their names |
| 5. **Heatmap** | Which sports is a country strong in, and when? | medals | Click on a row selects a sport, click on a column selects that Games |
| 6. **Demographics** (age groups, men and women side by side, share of women as text) | Who takes part? | participants | None of its own; reacts to the others |

**Calculations over a period**
- A country-Games counts only if the country took part and has the value we need. For medals per million that is population. For the scatter plot it is also GDP.
- Medals per million = medals from those Games / average population over **the same** Games.
- GDP per capita = average over the same Games.
- The tooltip shows how many Games were used, for example "Upoštevane igre: 14 od 28".
- Countries without data are left out, and their number is shown under the chart.
- GDP is in current US dollars, not corrected for inflation. Comparing countries within one period is fine; growth over time is overstated.

**Chart behaviour**
- Clicking a sixth country changes nothing and shows a short message in the filter bar.
- Ranking: if countries or athletes are tied at the cut-off, a note says how many more have as many medals. Equal totals share a rank; the one with more golds is listed first.
- Ranking of continents: special teams without a continent are left out. Selected countries change nothing there. Ranking of athletes: a color shows for which selected country they competed.
- Demographics: one card over the full width. It shows everyone who took part, so a selected medal type changes nothing there, and a note says so.
- Time chart: summer and winter are separate lines (solid and dashed) and are never joined. The x axis is a real scale of years.
- Heatmap: one card over the full width. Summer Games come first, then winter Games; each cell shows its number of medals. Sports without medals in the selection are hidden and counted below. Blank means that the sport was not held or the country was not there.
- Heatmap: the year above a column and the name of a sport are clicked, not the cells, because a cell belongs to both.
- Heatmap: a click on a column sets period and season to that Games. A click on the selected column returns to all years and both seasons. The previous selection is not stored.
- Map: it has a color legend. "0 medalj" and "ni podatkov" look clearly different.
- One filter bar for all charts: country, sport, period, season, medal type, reset. It stays visible while scrolling (not on phones). A chart only has switches for its own measure.
- Long names that are cut off show the whole name in a tooltip.
- Countries without a map shape can be selected in the filter bar.
- Every chart shows its current selection in its title or subtitle.

**Removed or merged**

| Now | What happens |
|---|---|
| Gender ring + age bars | Merged into 6 |
| "Medalje po državah", medal-type chart for selected countries | Merged into 2 |
| Country timeline, GDP timeline, participation chart | Merged into 3 |
| Medals by sport (two charts) | Covered by 5 |
| Four number tiles, play button, medals per 100 athletes, total GDP, event search and sorting | Removed: not in the proposal, or not worth the extra controls in a user test |
| Selecting single events (e.g. 100 m) | Removed (decision 3) |

---

## 5. New data format

**Idea:** Python cleans the data and writes small tables. The browser filters and counts them. Every selection then works in every chart, and each count is written only once.

One file, `data.js`, which sets `App.data`. Tables are stored by column, because repeating the key names in 185,000 rows would waste space. Numbers in `games`, `country` and `sport` are positions in the lists. `type` is 0 gold, 1 silver, 2 bronze. `athlete` is the ID from the Kaggle file.

```json
{
  "games":     [{"year": 2016, "season": "summer"}],
  "countries": [{"noc": "SLO", "name": "Slovenija", "iso3": "SVN", "continent": "Evropa", "historical": false}],
  "sports":    [{"sport": "Rowing", "name": "Veslanje"}],
  "economy":        {"games": [0], "country": [0], "gdp": [44736000000], "population": [2065042]},
  "medals":         {"games": [0], "country": [0], "sport": [0], "type": [0], "count": [1]},
  "athleteMedals":  {"games": [0], "country": [0], "sport": [0], "type": [0], "count": [1], "athlete": [122097]},
  "athleteNames":   {"122097": "Tina Trstenjak"},
  "participants":   {"games": [0], "country": [0], "sport": [0], "athlete": [122097], "female": [1], "age": [25]}
}
```

(The GDP and population values above only illustrate the format.)

| Table | One row is | Rows | Size | Used by |
|---|---|---|---|---|
| `medals` | medals of a country in a sport, Games and type | 10,854 | 0.14 MB | charts 1-5 |
| `athleteMedals` + `athleteNames` | the same per athlete (27,822 medalists) | 37,065 | 1.6 MB | ranking of athletes |
| `participants` | one athlete in one sport at one Games | 185,225 | 3.8 MB | demographics, athletes in the time chart |
| `economy` | one country at one Games it took part in; missing values are `null` | 3,803 | 0.10 MB | charts 1, 3, 4 |

**Total: 5.65 MB** (measured), close to today's 5.3 MB. The map file shrinks from 0.84 MB to 0.25 MB because we keep only code and shape.

**Counting distinct athletes.** Filter `participants`, then count different `athlete` numbers with a `Set`. An athlete at three Games or in two sports counts once. For age we take the age at the first Games in the selection. Example: Judo 2000-2016 has 1,410 athletes, while the sum over Games gives 1,941. One full pass over 185,222 rows took about 14 ms in Node, so no preparation step is needed.

**Medals and athlete medals are separate on purpose.** A relay gold is one medal for the country, but one for each member. Adding athlete medals would give wrong country totals.

**Hand-checked input tables** (new, in `app/data/`)
- `noc_table.csv`: NOC, Slovenian name, ISO code, continent, historical yes/no. 227 rows. This replaces all name matching.
- `sports_table.csv`: English and Slovenian sport name, 65 rows.
- `missing_results.csv`: Dæhlie's results.
- `name_fixes.csv`: repaired athlete names.
- `event_exceptions.csv`: the three exceptions to the medal rule.

Continents are geographic (from the map file; by hand for the 37 countries without a shape). So Turkey, Cyprus, Israel, Georgia, Armenia, Azerbaijan and Kazakhstan are in Asia, and Russia is in Europe.

Left out because no chart uses them: height, weight, host city, event names, totals that can be calculated.

---

## 6. Code structure

```
app/
  index.html                filter bar, chart containers, order of the scripts        197
  styles.css                                                                          431
  lib/d3.min.js             copy of the existing file
  data/                     data.js, world.js and the five hand tables
  prepare/
    main.py                 table of contents: runs the steps                         15
    tables.py               arranges all tables for data.js                           101
    write.py                writes one data file as a script                          14
    load.py                 reads CSVs, applies corrections and rules                 52
    medals.py               is_team_event, count_medals, athlete_medals               53
    economy.py              joins GDP and population by code                          19
    world_map.py            shrinks the map file, fixes the codes                     29
    test_output.py          checks from section 8                                     172
  js/
    app.js                  the global object App                                     3
    main.js                 table of contents: creates the bar and the charts         19
    selection.js            the shared selection and the country colors               83
    calculate.js            ALL calculations in the browser                           376
    calculate.test.js       tests for them, run with Node                             239
    controls.js             the filter bar                                            101
    card.js                 joins a chart with its title and switch                   31
    colorscale.js           colors and legend for map and heatmap                     34
    helpers.js              axes, tooltip, number format, empty charts                174
    charts/map.js           where are the successful countries?                       151
    charts/ranking.js       countries, continents, athletes                           217
    charts/timeline.js      medals and GDP over time                                  253
    charts/scatter.js       GDP against medals                                        264
    charts/demographics.js  age and sex of the athletes                               115
    charts/heatmap.js       sport x Games                                             199
```

The numbers are lines of code. Total: 3170 without the README, tests included.

**How it works, in four sentences**
1. `selection.js` holds the one selection: `{countries, sport, fromYear, toYear, season, medal}`.
2. The filter bar and clicks on charts call `select(change)`.
3. That function updates the selection and calls every draw function: the filter bar and the six charts.
4. Each chart asks `calculate.js` for its numbers and draws them.

**Main functions in `calculate.js`, one per chart:** `summarizeCountries`, `rankCountries`, `rankContinents`, `rankAthletes`, `buildTimeline`, `compareWithGdp`, `buildHeatmap`, `buildDemographics`. Medals are counted from raw rows once, in `medals.py`; the browser only adds them up in `countMedals`.

**Every chart file has the same form:** `createMap(parts, store)` returns `{draw(selection)}`. Learn one and you can explain all six.

**Every script has the same form:** it is wrapped in a function, takes what it needs from the global object `App`, and adds what others need with `Object.assign(App, {...})`. The order of the files is in `index.html`.

**No server.** The page opens with a double click. Browsers block ES modules and `fetch` for such pages, so we use normal `<script defer>` files, and Python writes the data as scripts too.

---

## 7. Usability test

The tasks are a usability test of the app: can people find answers that need more than one chart? There is no comparison with a second version.

Four tasks, each in two versions. In every task the answer from one chart is the selection for the next one. Answers were calculated from our data; the runner-up shows that there is no tie. All 8 versions were solved again in the finished page with the same answers.

**Task 1: ranking -> time chart -> demographics**
"Which country won the second most medals in this sport, Summer 2000-2016? At which of these Games did it win the most medals in this sport? What share of its athletes in this sport at those Games were women?"

| Version | Country | Games | Share of women |
|---|---|---|---|
| A: judo | France (23; Japan 44, Cuba 21) | 2012 (7; next 6) | 50 % (7 of 14) |
| B: shooting | Russia (25; China 39, Italy 20) | 2004 (10; next 6) | 33 % (8 of 24) |

**Task 2: scatter plot -> heatmap -> demographics**
"Of the countries with at least 15 medals at these Games, which has the lowest GDP per capita? In which sport did it win the most medals there? Which age group was the largest among its athletes in that sport?"

| Version | Country | Sport | Age group |
|---|---|---|---|
| A: 2000 Summer | Ukraine ($653; next China $969) | Boxing (5; next swimming 4) | 20-24 (8 of 11) |
| B: 2016 Summer | Azerbaijan ($3,881; next Kazakhstan $7,476) | Wrestling (9; next taekwondo 3) | 25-29 (9 of 14) |

**Task 3: time chart -> heatmap -> ranking**
"At which Summer Games from 1960 to 2016 did this country win the most medals? In which sport did it win the most medals there? Which country won the most medals in that sport at those Games?"

| Version | Games | Sport | Country |
|---|---|---|---|
| A: Bulgaria | 1980 (41; next 35) | Wrestling (10; next weightlifting 8) | Soviet Union (17; next Bulgaria 10) |
| B: Iran | 2012 (12; next 8) | Wrestling (6; next weightlifting 4) | Russia (11; next Azerbaijan 7) |

**Task 4: scatter plot -> time chart -> demographics**
"Which country won the most medals per million people in this sport at these Games? At which Summer Games from 1992 to 2016 did it win the most medals in this sport? How many athletes did it send in this sport to those Games?"

| Version | Country | Games | Athletes |
|---|---|---|---|
| A: canoeing, 2012 | Hungary (0.60; next Slovakia 0.37) | 2000 (7; next 6) | 15 |
| B: wrestling, 2008 | Georgia (1.04; next Armenia 0.65) | 2012 (6; next 4) | 13 |

**Actions needed.** One action is one changed filter or switch, or one click on a chart. These numbers were counted in the finished page, starting after a reset. Both versions of a task need the same number.

| Task | Shortest way | Actions |
|---|---|---|
| 1 | sport, season, from; click country; click Games | 5 |
| 2 | click Games; click country; click sport | 3 |
| 3 | country; click Games; click sport | 3 |
| 4 | sport; click Games; per million; click country; click second Games | 5 |

**What to measure:** time per task, correctness of each part, and a short questionnaire (easy to find answers, easy to connect charts, clear what is selected, confident in the answers). Participants and sessions are not part of this plan.

---

## 8. Data tests

| Check | Expected (G-S-B) | Source |
|---|---|---|
| USA 1984 Summer (tie) | 83-61-30 | [Olympedia](https://www.olympedia.org/editions/21) |
| USA 2000 Summer (two ties) | 37-24-32 | [Olympedia](https://www.olympedia.org/editions/25) |
| USSR 1988 Summer (tie, historical state) | 55-31-46 | [Olympedia](https://www.olympedia.org/editions/22) |
| East Germany 1988 Summer | 37-35-30 | [Olympedia](https://www.olympedia.org/editions/22) |
| Norway 2002 Winter (shared gold) | 13-5-7 | [Olympedia](https://www.olympedia.org/editions/47) |
| Norway 1992 / 1994 / 1998 Winter (Dæhlie added) | 9-6-5 / 10-11-5 / 10-10-5 | [Olympedia](https://www.olympedia.org/countries/NOR) |
| Bjørn Dæhlie, career | 8-4-0 | [Olympedia](https://www.olympedia.org/athletes/85378) |
| Germany 2008 Summer, **golds only** (dressage) | 16 | [Olympedia](https://www.olympedia.org/editions/53) |
| USA 2016 Summer | 46-37-38 | [Olympedia](https://www.olympedia.org/editions/59) |
| Slovenia 2014 Winter | 2-2-4 | [Olympedia](https://www.olympedia.org/editions/58) |

All values were read on these pages on 29 December 2026. We test only golds for Germany 2008 because later reallocation changed its silver and bronze.

Checks on the structure (source: our own rules):
- Every NOC in the results is in `noc_table.csv`, exactly once, with a name and a continent (special teams may have none).
- GDP and population equal the World Bank files. Only TPE and COK have neither. Historical states never get a value.
- Dæhlie's relay rows do not change any country total.
- Every repaired name equals the raw name once its special letters are removed.
- France, Norway and Kosovo have a map shape.
- 50 Games; no Art Competitions; no 1906.
- Judo 2000-2016 has 1,410 distinct athletes.
- No key appears twice in any table.

Calculations in the browser (`calculate.test.js`, from step 2 on): medals per million uses only Games with a population value, averages population over the same Games, and reports the number of Games used. The same for GDP in the scatter plot.

---

## 9. Build order

After each step we stop, report and wait for "next". Each finished step is one commit on the branch `refactor`, made by the students.

| Step | Result you can open and check | By |
|---|---|---|
| 1 | `prepare/`, the hand tables and the data tests | 30 Dec |
| 2 | Page with selection, both modes, control strips, **map and ranking** (countries); `calculate.js` with tests | 31 Dec |
| 3 | Time chart with period selection | 31 Dec |
| 4 | Heatmap and scatter plot | 1 Jan |
| 5 | Demographics; continents and athletes in the ranking | 1 Jan |
| 6 | Every cell of the linking matrix and all 8 task versions checked in both modes; README | 2 Jan |
| 7 | Simplified: one mode, one filter bar, no server | 2 Jan |

Not planned: small-country circles on the map, clicking a continent, GDP relative to the world average.

---

## 10. Decisions

1. Historical states stay separate, as they competed.
2. The 1906 Games and Art Competitions are left out.
3. Sports only, no single events.
4. One filter bar for all charts. (First: the same control strip on every chart.)
5. Only one mode: all charts share one selection. (First: also an unlinked mode for comparison.)
6. The page opens by double click, without a server.
7. Participants and sessions of the usability test are not planned here.
