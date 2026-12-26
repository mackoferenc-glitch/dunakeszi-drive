# Dunakeszi Drive – első technikai prototípus

Ez egy **1. szakaszos, böngészőben futó vezetési prototípus**, nem a teljes specifikáció kész játéka.

## Indítás
A PWA és a Service Worker HTTPS-en vagy localhoston működik. A fájlokat tedd statikus webtárhelyre, vagy futtasd helyi fejlesztői szerverrel:
`python -m http.server 8000`
Ezután nyisd meg a `http://localhost:8000` címet.

## Térképadatok
- OpenStreetMap / Overpass API adatokból tölt le úthálózatot, épületeket és vízfelületeket Dunakeszi környezetében.
- A letöltött nyers adatot a böngésző `localStorage`-ban gyorsítótárazza.
- Forrásmegjelölés: **© OpenStreetMap contributors**.
- A városadatok lekéréséhez az első indításkor internet kell. A teljesen offline, előre csomagolt térképadat a következő fejlesztési lépés.
- Az Overpass szolgáltatás elérhetősége és sebessége változhat.

## Irányítás
- WASD vagy nyílbillentyűk: kormányzás, gáz, fék/tolatás.
- Szóköz: kézifék.
- Telefonon a képernyőn lévő nagy gombok.

## Jelenlegi korlátok
A prototípusban már látható a valódi OSM úthálózatból generált útkép, épülettömbök, vízfelület, egyszerű fák, külső kamera, minimap és alap arcade vezetés. Még nincs kész:
- valódi útszegmens-alapú autóütközés és járdaszegély;
- útvonalgráf, forgalom és rendőrségi AI;
- küldetésrendszer, sérülésmodell, mentés és hang;
- teljesen offline térképcsomag és optimalizált csempés betöltés;
- részletes, eljárásos homlokzatok, LOD és adaptív minőség.

## Jogi megjegyzés
Az OSM-adatok ODbL licenc alatt érhetők el. A játékban és a kapcsolódó kiadványokban megfelelő attribúció szükséges. A prototípus nem tartalmaz Google-térképet, valódi márkajelzést vagy üzletlogót.


## Android APK készítése telefonról, felhőben
A csomag tartalmaz GitHub Actions munkafolyamatot. A teljes projektet GitHub-repozitóriumba kell feltölteni, majd az Actions lapon elindítani az **Android APK build** munkát. Sikeres futás után a `dunakeszi-drive-debug-apk` nevű artifactból letölthető az `app-debug.apk`.
Ez még tesztelésre szánt debug APK, nem Play Áruházba feltölthető kiadás. A GitHub-fiók és a repozitórium létrehozása/feltöltése szükséges.
