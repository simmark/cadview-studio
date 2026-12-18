# Preview: freie 360°-Drehung und Ausrichten (Viewer)

Stand: Preview-Kanal `channel-r5`, am 18.12.2026 auf ausdrückliche Freigabe auch in Stable (Wurzel, `channel-r2`) übernommen. Stable und Preview enthalten dieselben Dateien dieser Funktion; der Editor in `preview/editor/` ist nicht betroffen.

## Was neu ist

1. **Freie Drehung (Trackball)**: Die Maus-/Touch-Drehung im Viewer dreht um die Achsen der Kamera
   und hat keinen Anschlag an den Polen mehr. Man kann das Modell endlos in alle Richtungen drehen.
   Der Knopf „Drehen: frei / Drehtisch“ in der Werkzeugleiste schaltet auf das alte Verhalten
   (Drehtisch um die Welt-Z-Achse) um. Die Wahl bleibt im Browser gespeichert (`cv-orbit-mode`).
   Beim Wechsel auf Drehtisch wird der Horizont wieder aufgerichtet.
2. **Modus „Ausrichten“** (neben Ansehen, Messen, Schnitt):
   - *Boden-Fläche*: ebene Fläche anklicken, sie wird zum Boden (Normale −Z). Optional eine zweite
     Fläche als „Vorne“. Das Modell wird auf z = 0 gesetzt und in XY mittig zentriert.
   - *3 Punkte*: drei Punkte auf dem Boden anklicken (funktioniert auch bei STL/Netz).
   - *Ursprung + Achsen*: Ecke als Ursprung, dann Kanten oder ebene Flächen als X und Y,
     optional Z. Das Koordinatensystem ist rechtshändig (Z = X × Y). Mit Umkehr-Knöpfen für X und Y.
   - *Schnell drehen*: ±90° um X/Y/Z, „Oben ↔ Unten“, „Zentrieren“, „Zurücksetzen“.
   - Vorschau (Achsen/Punkte) im 3D-Fenster, Esc verwirft die Auswahl.
   - Die Ausrichtung ist ein Ansichtsschritt: Messen, Schnitt und die Exporte GLB/STL/OBJ folgen ihr.
     Die Originaldatei bleibt unverändert. Strg+Z macht jeden Schritt rückgängig.
   - Das Etikett „geändert“ erscheint nur bei echten Geometrieänderungen, nicht bei reinem Ausrichten.

## Geänderte und neue Dateien (identisch unter `preview/` und in der Wurzel)

- neu: `src/register/orient.js` (Operation `orient`, versteckt, Matrix × bestehende Körpermatrix)
- neu: `apps/cadview/js/orient.js` (Oberfläche und Logik)
- neu: `tools/preview-orient-hooks.mjs` (Patch-Skript für die minifizierten Build-Dateien)
- ersetzt: `src/viewer/navigation.js` (lesbare Fassung, `orbitMode`, `setOrbitMode`, `levelHorizon`)
- per Skript gepatcht: `apps/cadview/js/app.js`, `panels.js`, `edition.js`, `i18n.js`,
  `src/register/view.js`, `apps/cadview/cadview.css`
- angepasst: `sw.js` (Precache + Cache-Name `…-channel-r5`), `index.html` (modulepreload), `CHANNEL.json`

## Wichtig: Quell-Repo

Die Dateien im Repo sind ein minifizierter Build aus dem lokalen Quell-Repo `simonlation-cad`.
Bei einem neuen Build werden diese Änderungen überschrieben. Zum Übernehmen:

1. `navigation.js`, `register/orient.js` und `apps/cadview/js/orient.js` ins Quell-Repo kopieren.
2. Die Hooks dort von Hand setzen oder nach dem Build erneut ausführen:
   `node tools/preview-orient-hooks.mjs preview` (Preview) bzw. `node tools/preview-orient-hooks.mjs .` (Stable) (idempotent; jeder Anker muss genau einmal passen).
3. `node --test tools/channel-check.test.mjs` laufen lassen.

## Getestet (Chrome, headless, lokal)

- Drehung: 8 senkrechte Züge à 500 px; frei läuft durch beide Pole, Drehtisch bleibt wie bisher bei 0,994 hängen.
- Ausrichten mit echten Mausklicks: Boden-Fläche, Boden + Vorne, 3 Punkte, Ursprung + X/Y/Z,
  nur X/Y (Determinante +1, keine Spiegelung), Schnelldrehungen, Zentrieren, Zurücksetzen, Strg+Z/Wiederholen.
- Schief gedrehtes Modell (37°): angeklickte Fläche wird zum Boden (Normale −Z).
- Export GLB/STL/OBJ, Schnitt und Messen nach dem Ausrichten funktionieren.
- Handy-Layout (390×844) ansehen, Kanal-Test: 6 bestanden.

## Grenzen

- Nicht auf echten Geräten und nicht mit Touch-Gesten getestet.
- STL/Netz hat keine echten Flächen: dort „3 Punkte“ verwenden.
- Die Schnelldrehungen drehen um den Ursprung.
- Der Editor in `preview/editor/` nutzt weiter three OrbitControls und hat dort noch den Anschlag an den Polen.
- Ein Pro-Build müsste den Filter für versteckte Operationen (`hidden`) im Bearbeiten-Dock ebenfalls übernehmen.
