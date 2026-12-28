# Olimpijske igre skozi podatke

Projekt pri predmetu Interaktivnost in oblikovanje informacij. Interaktivna
vizualizacija raziskuje nastope na poletnih in zimskih olimpijskih igrah,
medalje, športnike in povezavo z gospodarskimi podatki.

## Zagon

Odpri `index.html` neposredno v brskalniku. Za prikaz ni potreben lokalni
strežnik, internetna povezava ali zunanja knjižnica. Stran uporablja lokalni
`olympics-data.js`, ki vsebuje vnaprej obdelane povzetke podatkov, in lokalno
različico D3.js v `d3.min.js` za razsevni graf.

Če se izvorne datoteke v `data/` spremenijo, povzetek ponovno ustvari z ukazom:

```powershell
python prepare_data.py
```

Skripta uporablja samo standardno knjižnico Pythona.

## Podatkovni viri

- `data/athlete_events.csv`: 271.116 zapisov nastopov športnikov med letoma
  1896 in 2016, s podatki o starosti, spolu, višini, teži, državi/NOC, športu,
  dogodku in medalji.
- `data/noc_regions.csv`: preslikava 230 kod NOC v regije.
- `data/API_NY.GDP.MKTP.CD_DS2_en_csv_v2_59541.csv`: BDP držav v tekočih USD,
  večinoma za leta 1960–2025.
- `data/API_SP.POP.TOTL_DS2_en_csv_v2_66.csv`: prebivalstvo držav po indikatorju
  Svetovne banke SP.POP.TOTL za leta 1960–2025.
- `countries.geojson`: poenostavljene državne meje Natural Earth 1:110m,
  uporabljene izključno za analitični zemljevid.
- Preostali datoteki `Metadata_*.csv` vsebujeta metapodatke Svetovne banke.

## Vizualizacije

Stran vsebuje filtre po sezoni in letu ter grafe udeležbe skozi čas, zastopanosti
spolov, medalj po državah in športih, starostne porazdelitve ter primerjavo
medalj z BDP.

Nova raziskovalna komponenta vključuje razsevni graf BDP–medalje z logaritemsko
ali linearno lestvico, časovni drsnik, izbiro športa in discipline, izbiro vrste
medalje, velikost točk po delegaciji, trendno premico in korelacijski koeficient,
ter pravokotno izbiro držav. Tematska matrika prikazuje dejanske prvine programa
po izdajah in loči odsotnost, prisotnost države brez medalje ter osvojeno medaljo.
Primerjalni del omogoča do pet hkrati izbranih držav in prikazuje časovne vrste
medalj, športne dosežke, BDP ter razčlenitev medaljnih vrst.

Medaljne vrstice v izvorni datoteki ponavljajo medaljo za vsakega člana ekipe.
Obdelava ekipo prepozna po več različnih športnikih v istem ekipnem medaljnem
rezultatu, zato loči ekipne medalje po imenu ekipe in posamezne medalje po
športniku, ne po besedilu discipline. Zgodovinski NOC-i niso nujno primerljivi
z današnjimi državami; dvoumne zgodovinske delegacije so izključene iz
BDP-primerjav. BDP je nominalen in ni preračunan na prebivalca ali inflacijo;
prikaz je raziskovalen in ne dokazuje vzročnosti. Podatki o BDP se začnejo šele
leta 1960.
