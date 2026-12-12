# DevPath Academy

DevPath Academy és una acadèmia tecnològica personal, gratuïta i **local-first**. Avalua el que ja saps, detecta llacunes, construeix itineraris personalitzats, proposa exercicis i projectes, registra evidències del progrés i recomana el següent pas. Tot funciona al navegador: no hi ha backend, comptes, subscripcions ni enviament de dades personals.

## Què pots fer

- **Diagnòstic inicial**: objectius, disponibilitat i especialitats; autoavaluació per competència (nivells 0–4) i preguntes que verifiquen el que declares.
- **Especialitats i competències**: Desenvolupament de programari i Ciberseguretat (actives) i deu especialitats més preparades per afegir-hi contingut. Cada competència té objectius, prerequisits obligatoris i recomanats, criteris observables per nivell, evidències requerides i criteris de domini.
- **Itineraris**: generals, d’especialització i d’objectiu professional, més itineraris de reforç i personalitzats generats a partir del teu estat. Calculen llacunes i progrés; els prerequisits recomanats no bloquegen.
- **Recursos**: catàleg local de 83 recursos reals verificats (cost, idioma, nivell, limitacions i data de verificació) amb filtres, estat personal i recursos propis.
- **Pràctica**: exercicis amb pistes progressives, criteris d’avaluació i solució de referència; projectes de portafolis amb enllaç i reflexió.
- **Progrés**: nivell declarat i nivell verificat per separat, historial d’evidències que no se sobreescriu, avisos de repàs, sessions d’estudi i exportació en Markdown o JSON.

### Com es verifica una competència

Completar un recurs **no** equival a dominar una competència. Cada evidència té un pes:

| Evidència                              | Pes |
| -------------------------------------- | --- |
| Contingut consultat / declaració       | 0   |
| Resposta correcta al diagnòstic        | 1   |
| Exercici completat (tots els criteris) | 2   |
| Projecte amb enllaç i reflexió         | 3   |

Els nivells 1–2 necessiten un pes ≥ 2; el nivell 3, ≥ 4 amb un exercici o projecte; el nivell 4, ≥ 6 amb un projecte. Veure la solució de referència abans d’acabar rebaixa un nivell l’evidència de l’exercici. Les evidències no s’editen: retirar-ne una crea un registre nou.

### Ciberseguretat

Tota la pràctica de ciberseguretat és legal i autoritzada: laboratoris propis (màquines virtuals o Docker locals), CTF i plataformes educatives. Cada activitat ofensiva comença amb un abast escrit i no proposa actuar sobre sistemes aliens.

## Arquitectura

Angular 21 standalone i zoneless, Signals i TypeScript estricte:

- `src/app/domain`: model de competències, contingut, aprenent, motor d’itineraris, validació i exportadors. TypeScript pur, sense dependències d’Angular.
- `src/app/platform/learning`: càrrega i validació de paquets de contingut, repositori d’aprenentatge (Dexie) i servei de lectura amb Signals.
- `src/app/platform/storage`, `backup`, `browser`: base IndexedDB, migracions, backups, quota i tema.
- `src/app/features`: pàgines (inici, diagnòstic, especialitats, competències, itineraris, recursos, pràctica, portafolis, progrés, perfil i dades).
- `src/app/shared`: etiquetes, utilitats i components de presentació.
- `public/content`: paquets de contingut educatiu versionats (`manifest.json`, `core.json`, `software-development.json`, `cybersecurity.json`, `resources.json`).

Decisions: [`0001-local-first.md`](docs/architecture/0001-local-first.md) i [`0002-learning-platform.md`](docs/architecture/0002-learning-platform.md).

## Requisits i execució

Cal **Node.js 24 o superior** i **npm 11 o superior**. En Windows, fes servir `npm.cmd`:

```powershell
npm.cmd install
npm.cmd start
```

L’aplicació queda disponible a `http://localhost:4200`. No cal cap servei extern.

## Validació

```powershell
npm.cmd run typecheck
npm.cmd run test:run
npm.cmd run build
npm.cmd run format:check
npm.cmd run e2e
```

Les mateixes comprovacions s’executen a GitHub Actions (`.github/workflows/ci.yml`) en cada pull request i en cada push a `main`.

Les proves E2E usen Playwright amb Chromium (`npx.cmd playwright install chromium` la primera vegada), arrenquen un servidor de desenvolupament al port 4300 i inclouen comprovacions d’accessibilitat amb axe-core en els temes clar i fosc. Les proves Vitest usen `fake-indexeddb` i validen el contingut publicat amb el mateix validador que l’aplicació.

## Contingut educatiu

El contingut no es desa a IndexedDB ni als backups: es carrega de `public/content`, es valida en temps d’execució (identificadors, referències, cicles de prerequisits, URL només HTTPS sense credencials, mides i caràcters de control) i es manté en memòria. Si un paquet no és vàlid, l’aplicació mostra un error i no el fa servir. Les dades personals referencien el contingut per identificadors immutables, de manera que actualitzar un paquet no fa perdre el progrés. La base registra a `contentVersions` les versions de contingut vistes.

Els recursos es van verificar el 2026-12-08. Preus, condicions i disponibilitat poden canviar: cada recurs indica la data de verificació, el cost (gratuït o parcialment gratuït), les limitacions i, quan no s’ha pogut confirmar alguna dada, el marca com a **no verificat**. L’aplicació no fa cerques en línia.

Per afegir una especialitat: posa-la en estat `active` a `core.json` amb les seves àrees, crea un paquet amb competències, activitats, itineraris i preguntes, afegeix-lo a `manifest.json` i executa `npm.cmd run test:run` (la prova d’integritat valida tots els paquets publicats).

## Dades locals

La base IndexedDB `devpath-academy` té l’esquema v2: les quatre taules originals (perfil, configuració, historial de backups, versions de contingut) i nou taules d’aprenentatge (perfil d’aprenent, nivells declarats, evidències, progrés de recursos, recursos propis, itineraris, intents d’activitats, projectes i sessions d’estudi). La migració v1 → v2 només afegeix taules i conserva les dades existents.

IndexedDB està lligat a l’**origen** i al perfil del navegador. Canviar d’origen, usar mode privat o esborrar les dades del lloc pot fer que la base desaparegui. Fes backups periòdics.

## Backup i restauració

A **Dades i backups** es pot exportar tota la base a JSON (màxim 50 MiB), calcular-ne l’empremta SHA-256, inspeccionar un backup en una base temporal i restaurar-lo amb confirmació explícita. La restauració s’executa en una sola transacció: si falla, es conserven les dades anteriors.

S’accepten backups de l’esquema v1 i v2 amb els esquemes de taula exactes de la seva versió. Restaurar un backup v1 substitueix les dades originals i deixa buides les taules d’aprenentatge. Totes les dades d’aprenentatge es validen abans d’importar-les. L’empremta SHA-256 no prova l’autenticitat per si sola.

L’exportació **Markdown/JSON** de la pàgina de progrés és un resum llegible i portable (compatible amb eines de notes en Markdown); no substitueix el backup complet.

## PWA i funcionament offline

En builds de producció, el service worker precarrega el shell i els paquets de contingut (`/content/**`), de manera que l’acadèmia funciona offline després d’una primera càrrega, també amb enllaços directes a qualsevol pàgina. Els recursos externs necessiten connexió.

Quan es publica una versió nova, l’aplicació la descarrega en segon pla i mostra l’avís «Hi ha una nova versió»: el botó «Actualitza ara» l’activa i recarrega la pàgina sense tocar les dades locals. Si una altra pestanya actualitza la base de dades, aquesta pestanya demana recarregar.

`index.html` inclou una política de seguretat de contingut (CSP) que només permet scripts, dades i fonts del mateix origen. Si es publica en un servidor propi, es recomana enviar-la també com a capçalera HTTP.

## Versions i llicència

La versió actual és `1.0.0-rc.1`. Els canvis es documenten a [CHANGELOG.md](CHANGELOG.md). El codi es distribueix amb [llicència MIT](LICENSE).

## Cost i privacitat

Cost operatiu zero: sense backend, comptes, subscripcions, analítica ni serveis cloud. Les dades personals no surten del navegador. No hi ha intel·ligència artificial ni crides a APIs externes; només s’obren enllaços externs quan l’usuari hi fa clic.
