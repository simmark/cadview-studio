# CADVIEW Studio 2 (Viewer)

Gebaute Ausgabe des CADVIEW-2-Viewers: STEP, IGES, BREP, NEXF (lesen), STL, GLB und OBJ ansehen, messen, schneiden,
Smartphone-Inspektion mit Vollbild und Gyro. Lokal im Browser, kein Upload, keine Drittanbieter-Anfragen.

Diese Dateien sind ein **Build** (`node tools/build.mjs viewer` im SIMONLATION-CAD-Quellrepository), nicht von Hand zu bearbeiten.
Stand und Umfang: `BUILD.json`. Das bisherige CADVIEW 1.5 liegt unverändert im Wurzelordner dieses Repositories.

Bibliotheken: three.js (MIT), three-mesh-bvh (MIT), fflate (MIT), occt-import-js (LGPL-2.1) auf Basis von Open CASCADE Technology;
Lizenztexte in `vendor/`.

## Release-Kanäle

Stable bleibt im Repository-Wurzelverzeichnis; der getrennte Testbuild liegt unter `preview/`. Details und Freigabeprozess: [Release Channels](docs/RELEASE-CHANNELS.md).
