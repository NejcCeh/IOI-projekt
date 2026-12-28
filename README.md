# Olimpijske igre skozi podatke

Interaktivna vizualizacija za predmet Interaktivnost in oblikovanje
informacij. Projekt preučuje, kako so olimpijski dosežki držav povezani z
gospodarsko razvitostjo, velikostjo prebivalstva in velikostjo delegacije.
Vizualizacije uporabljajo podatke o nastopih med letoma 1896 in 2016.

## Raziskovalni cilj

Glavno vprašanje je:

> Kako se absolutne in normalizirane olimpijske medalje države povezujejo z
> nominalnim BDP, BDP na prebivalca in velikostjo države?

Primerjave so opisne. Korelacija ali časovna sočasnost ne dokazujeta vzročnosti.
Program loči poletne in zimske izdaje, aktualne države in zgodovinske delegacije
ter ne predstavlja manjkajočih podatkov kot ničel.

## Projektna struktura

- `index.html` — struktura akademske vizualizacije in vse krmilne komponente.
- `styles.css` — odziven, brezgradnijski vizualni sistem.
- `app.js` — koordiniranost grafov, D3 risanje, filtriranje in interakcije.
- `prepare_data.py` — reproducibilna priprava podatkov iz izvornih CSV datotek.
- `test_prepare_data.py` — enote za medaljne, normalizirane in časovne agregacije.
- `olympics-data.js` — generiran lokalni podatkovni modul za brskalnik.
- `d3.min.js` — lokalna distributivna kopija D3.js za delo brez omrežja.
- `countries.geojson` — poenostavljene državne meje Natural Earth 1:110m.
- `data/` — izvorni podatki, BDP, prebivalstvo in metapodatki.

## Namestitev in zagon

Za enostavnejši način razvoja odprite projekt z lokalnim HTTP strežnikom:

```powershell
python -m http.server 8000
```

Nato odprite `http://localhost:8000/index.html`. Projekt se ne povezuje z
vnanjimi API-ji med uporabo.

Program lahko odprete tudi neposredno preko `index.html`, če brskalnik dovoli
lokalno nalaganje JavaScript in JSON/GeoJSON datotek.

## Ponovna priprava podatkov

Python skripta uporablja samo standardno knjižnico:

```powershell
python prepare_data.py
```

Vhodni podatki morajo ostati v `data/`:

- `athlete_events.csv`
- `noc_regions.csv`
- `API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv`
- `Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv`
- `API_SP.POP.TOTL_DS2_en_csv_v2_66.csv`

Skripta ponovno ustvari `olympics-data.js`. Za preverjanje enot uporabite:

```powershell
python -m unittest -v test_prepare_data.py
```

## Podatkovni viri

- **Olimpijski nastopi:** `data/athlete_events.csv`, 271.116 vrstic.
- **NOC–regije:** `data/noc_regions.csv`.
- **Nominalni BDP:** Svetovna banka, indikator `NY.GDP.MKTP.CD`,
  datoteka `API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv`.
- **Prebivalstvo:** Svetovna banka, indikator `SP.POP.TOTL`,
  datoteka `API_SP.POP.TOTL_DS2_en_csv_v2_66.csv`.
- **Geografija:** Natural Earth 1:110m,
  `countries.geojson`, povezava z oznakami ISO 3166-1 alpha-3.
- **JavaScript knjižnica:** lokalna D3.js 7 distribucija, `d3.min.js`.

## Medaljna agregacija

Medaljne vrstice v izvornih podatkih se lahko ponavljajo za člane ene ekipe.
Skripta združi medaljni rezultat po let, sezoni, NOC, športu, disciplini,
vrsti medalje in imenu ekipe. Če ima rezultat več različnih športnikov, se
medalja šteje kot ena ekipna medalja. Če ima rezultat enega športnika, se šteje
kot posamezna medalja tega športnika.

Tako se razlikujejo:

- različni športniki,
- nastopi ali zapisi športnik–dogodek,
- posamezne medalje,
- ekipne medalje.

## Normalizacija

Za državo in leto olimpijske izdaje se uporabljajo naslednje formule:

- BDP na prebivalca = nominalni BDP / prebivalstvo.
- Medalje na milijon prebivalcev = medalje × 1.000.000 / prebivalstvo.
- Medalje na 100 sodelujočih športnikov =
  medalje × 100 / številko sodelujočih športnikov.

Katerakoli normalizirana vrednost ostane `null`, če je imenovalec manjši ali
enak nič ali če podatka o imenovalcu ni. Vrednosti se ne interpolirajo ali
izmišljajo.

## Koordinirane interakcije

Razsevni graf, zemljevid, matrika in primerjalni grafi delijo stanje izbrane
države, leta, sezone, športa in discipline. Klik ali čopiranje lahko izbere do
pet držav. Premik miške nad razsevno točko ne ponovno izrisuje celotnega grafa.

Za enostavno nekoordinirano kontrolno različico odprite:

```text
http://localhost:8000/index.html?baseline=1
```

Nastavitev izbriše koordinacijo med primerjalnimi pogledi, vendar obdrži isti
prikaz in krmilnike. Ni treba vzdrževati druge kopije aplikacije.

## Omejitve

- Nominalni BDP ni prilagojen inflaciji ali kupni moči.
- Podatki o prebivalstvu in BDP nimajo popolne zgodovinske pokritosti.
- Zgodovinski NOC-i niso vedno preslikani na eno današnjo državo.
- Zaradi tega se dvoumne delegacije iz ekonomskih primerjav izključijo.
- Podatki o starosti, višini ali teži so lahko manjkajoči.
- Medaljni dosežki pred sodobnimi standardi in reševanja poznejših diskvalifikacij
  niso nujno popolnoma enaki uradnim popolnim tabelam.
- Korelacije in trendne premice opisujejo vzorec izbranega vzorca, ne vzroka.

## Načrt evalvacije

Evalvacijski protokol primerja koordinirano vizualizacijo z nekoordinirano
kontrolno različico `?baseline=1`.

1. Preverite 12–20 udeležencev z enakimi raziskovalnimi nalogami:
   najdi državo z največjim številom medalj, primerjaj izbrano državo med
   izbrano poletno izdajo, najdi šport z največjim deležem medalj in prepoznaj
   državo z nič medalj kljub sodelovanju.
2. Na vsaki nalogi merite čas do odgovora, pravilnost odgovora in zaupanje.
3. Izmenjajte vrstni red obeh pogojev in uporabite isto nalogo ter časovno omejitev.
4. Po vsaki različici uporabite krajši vprašalnik o jasnosti, delu z filtrirnimi
   kontrolami, koordinaciji med grafikoni, zaznavni obremenitvi in zaznavni
   uporabnosti.
5. Zbrani podatki se analizirajo kot časovna uspešnost, natančnost in subjektivna
   ocena. Model ne sme trditi vzročne prednosti koordinacije brez dovolj velike
   vzorce in ustrezne statistične analize.

Ta dokument opisuje načrt evalvacije, ne objavljenih rezultatov študije.
