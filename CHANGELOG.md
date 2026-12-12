# Changelog

Tots els canvis rellevants de DevPath Academy es documenten aquí. El format segueix
[Keep a Changelog](https://keepachangelog.com/ca/1.1.0/) i el projecte usa
[versionat semàntic](https://semver.org/lang/ca/).

## [Unreleased]

## [1.0.0-rc.1] - 2026-12-12

Primera candidata a versió estable.

### Afegit

- Plataforma d’aprenentatge local-first: diagnòstic, especialitats (desenvolupament de
  programari i ciberseguretat), 44 competències amb 4 nivells, 8 itineraris, 73 activitats,
  132 preguntes de diagnòstic i 83 recursos verificats.
- Pràctica amb pistes progressives i criteris d’avaluació, portafolis de projectes i progrés
  amb evidències, sessions d’estudi i exportació en JSON i Markdown.
- Redisseny visual «Dark Tech» amb temes fosc i clar, navegació lateral agrupada i navegació
  inferior a mòbil.
- Avís quan hi ha una nova versió de l’aplicació descarregada, amb el botó «Actualitza ara».
- Avís quan una altra pestanya actualitza o bloqueja la base de dades local.
- Integració contínua a GitHub Actions: typecheck, format, proves unitàries, build i E2E.
- Icones PNG (192, 512 i maskable) i icona per a iOS.
- Política de seguretat de contingut (CSP) que només permet recursos del mateix origen.
- Llicència MIT.

### Corregit

- Els enllaços directes a competències, activitats i itineraris (identificadors amb punts,
  com `/competencies/dev.html`) ara funcionen offline.
- La restauració de backups rebutja fitxers de més de 50 MiB i funciona sense Zone.js.

### Canviat

- El color del tema i de les icones s’alinea amb la nova paleta (`#111322`).
- El CSS crític ja no s’insereix en línia a `index.html`, per complir la CSP sense
  gestors d’esdeveniments en línia.
