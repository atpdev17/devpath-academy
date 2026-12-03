# DevPath Academy

DevPath Academy és una aplicació Angular **local-first** per conservar al navegador un perfil mínim de desenvolupador i gestionar-ne còpies de seguretat. Aquest primer increment de la Fase 1 no inclou contingut educatiu, backend, sincronització al núvol ni funcionalitats d’intel·ligència artificial.

## Arquitectura

L’aplicació usa Angular standalone, TypeScript estricte i una organització feature-first:

- `src/app/core`: models i validacions de domini.
- `src/app/platform/storage`: base Dexie i repositoris reactius.
- `src/app/platform/backup`: exportació, inspecció i restauració.
- `src/app/platform/browser`: quota, persistència del navegador i tema.
- `src/app/shared`: utilitats sense lògica de negoci.
- `src/app/features`: Dashboard, My Developer Profile i Data & Backups.

La decisió local-first es documenta a [`docs/architecture/0001-local-first.md`](docs/architecture/0001-local-first.md).

## Requisits i execució

Cal **Node.js 24 o superior** i **npm 11 o superior** (declarats a `engines` de `package.json`). En Windows, fes servir `npm.cmd`:

```powershell
npm.cmd install
npm.cmd start
```

L’aplicació de desenvolupament queda disponible habitualment a `http://localhost:4200`. No cal cap servei extern.

## Validació

```powershell
npm.cmd run typecheck
npm.cmd run test:run
npm.cmd run build
npm.cmd run format:check
npm.cmd run e2e
```

Les proves E2E usen Playwright amb Chromium (`npx.cmd playwright install chromium` la primera vegada) i arrenquen automàticament un servidor de desenvolupament al port 4300.

Les proves Vitest usen `fake-indexeddb`; no depenen de xarxa ni de dades del navegador real.

## Dades locals

La base IndexedDB de producció es diu `devpath-academy` i actualment té l’esquema v1. Conté el perfil principal, configuracions, historial d’operacions de backup i versions de contingut. En aquest increment no s’importa cap contingut educatiu.

IndexedDB està lligat a l’**origen** (protocol, host i port) i al perfil del navegador. Canviar d’origen, usar mode privat o esborrar les dades del lloc pot fer que la base no sigui accessible o desaparegui. La quota i la persistència són estimacions/decisions del navegador; l’aplicació no les pot garantir.

## Backup i restauració

A **Data & Backups** es pot:

1. exportar tota la base a JSON Dexie llegible (si el fitxer generat supera 50 MiB, es rebutja i no es descarrega ni es registra, perquè no es podria restaurar);
2. calcular i registrar-ne l’empremta SHA-256;
3. seleccionar un backup de fins a 50 MiB;
4. inspeccionar-ne format, nom de base, versió, esquemes de taula i registres en una base temporal;
5. confirmar explícitament la substitució de les dades locals.

El registre d’exportació es crea **després** de generar el blob. Per tant, descriu l’operació feta però no forma part del mateix fitxer exportat. L’empremta SHA-256 es calcula també durant la inspecció i es mostra perquè es pugui consultar o copiar. No es compara amb cap manifest o fitxer sidecar independent i fiable: per si sola no prova autenticitat ni garanteix que el backup no hagi estat substituït o manipulat.

Una inspecció fallida no modifica la base activa. La importació i l’alta del registre de restauració s’executen en una única transacció sobre totes les taules; si qualsevol dels dos passos falla, la transacció fa rollback i conserva les dades anteriors.

Un backup només es restaura sobre una base amb el mateix nom, versió i esquemes exactes de taula, ignorant únicament diferències d’espais als strings d’esquema. No hi ha migració de backups entre versions ni compatibilitat amb esquemes anteriors o posteriors. Això protegeix contra importar per error dades incompatibles, però també significa que els backups de noms alternatius de test no són intercanviables amb producció.

## PWA i funcionament offline

El service worker s’activa només en builds de producció. El shell de l’aplicació es pot servir offline després d’una primera càrrega correcta en un origen segur compatible. El manifest usa una icona SVG pròpia; alguns sistemes operatius poden preferir PNG per a determinades superfícies d’instal·lació.

## Cost i privacitat

El projecte funciona amb cost operatiu zero: no hi ha backend, comptes, subscripcions ni serveis cloud. Les dades es mantenen localment. La IA està desactivada i no s’envia cap dada a models o APIs externes.
