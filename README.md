# Gliederpuppe

Eine Website für Zeichenreferenzen: ein 3D-Raum, in den man Figuren mit verstellbaren Gelenken und Objekte stellt, beleuchtet und als PNG oder PDF exportiert.

## Starten

Es gibt keinen Build-Schritt. Die Seite braucht nur einen einfachen Webserver, weil Browser JavaScript-Module nicht direkt aus Dateien laden:

```bash
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen. Zum Veröffentlichen genügt ein statischer Host wie GitHub Pages.

## Funktionen

- **Figuren:** nahtlose Körper mit Muskeln, Sehnen und Knochenpunkten; Geschlecht, Körperbau, Muskeln, Körperfett, Muskelzeichnung, Körpergröße, Proportionen, Farbe
- **Posieren:** Hände, Füße oder Kopf ziehen, Gelenke über Drehringe oder Regler einstellen, einzelne Finger, Spiegeln
- **Vorlagen:** 27 Posen, 8 Handhaltungen, eigene Posen speichern
- **Objekte:** 29 Stück, darunter Sessel, Stuhl, Bett, Ball, Schwert, Treppe und Grundkörper; Figuren können sich setzen und Gegenstände halten
- **Szene:** Licht, Schatten, Hintergrund, Darstellung (plastisch, zwei Töne, Linie, Silhouette), Querschnittslinien
- **Kamera:** Blickwinkel, Brennweite von 6 bis 200 mm (unter 20 mm mit Fischaugen-Wölbung), Bildformate, Hilfslinien
- **Export:** PNG (auch transparent) und PDF, bis 5000 Pixel, auf Wunsch als Blatt mit vier Ansichten

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/figure.js`, `js/loft.js` | Skelett, Körperformen, Gelenkgrenzen |
| `js/anatomy.js` | Muskeln, Sehnen und Knochenpunkte |
| `js/skin.js` | Verschmelzen der Körperteile zu einer Haut |
| `js/poses.js` | Posen und Handhaltungen |
| `js/props.js` | Objekte |
| `js/ik.js`, `js/interact.js` | Ziehen, Anklicken, Drehringe |
| `js/stage.js`, `js/materials.js` | Raum, Licht, Kamera, Darstellung |
| `js/lens.js` | Objektiv und Fischauge |
| `js/app.js` | Szenendaten, Verlauf, Speichern |
| `js/ui.js`, `js/dom.js`, `css/style.css` | Oberfläche |
| `js/export.js`, `js/thumbs.js` | Bildausgabe, Vorschaubilder |

Neue Posen kommen als Eintrag in `POSES`, neue Objekte in `PROPS` dazu; die Oberfläche zeigt sie automatisch an.

Verwendet [three.js](https://threejs.org) (MIT) und die Schrift [Rubik](https://github.com/googlefonts/rubik) (OFL), beide im Repository enthalten.
