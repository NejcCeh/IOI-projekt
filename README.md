# Olimpijske igre skozi podatke

Projekt pri predmetu Interaktivnost in oblikovanje informacij. Interaktivna
vizualizacija raziskuje nastope na poletnih in zimskih olimpijskih igrah,
medalje, športnike in povezavo z gospodarskimi podatki.

## Zagon

Odpri `index.html` neposredno v brskalniku. Za prikaz ni potreben lokalni
strežnik, internetna povezava ali zunanja knjižnica. Stran uporablja lokalni
`olympics-data.js`, ki vsebuje vnaprej obdelane povzetke podatkov.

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
- Preostali datoteki `Metadata_*.csv` vsebujeta metapodatke Svetovne banke.

## Vizualizacije

Stran vsebuje filtre po sezoni in letu ter grafe udeležbe skozi čas, zastopanosti
spolov, medalj po državah in športih, starostne porazdelitve ter primerjavo
medalj z BDP.

Medaljne tabele v izvorni datoteki ponavljajo medaljo za vsakega člana ekipe.
Za prikaz državnih dosežkov zato štejemo unikatno kombinacijo NOC, športnega
dogodka in vrste medalje. Zgodovinski NOC-i niso nujno primerljivi z današnjimi
državami. BDP je nominalen in ni preračunan na prebivalca ali inflacijo; prikaz
je raziskovalen in ne dokazuje vzročnosti. Podatki o BDP se začnejo šele leta
1960, zato za starejše izdaje primerjava ni na voljo.
