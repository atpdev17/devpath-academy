# ADR 0002: Plataforma d’aprenentatge basada en competències

- **Estat:** Acceptada
- **Data:** 2026-12-08

## Context

DevPath Academy passa de ser un perfil local amb backups a ser una acadèmia tecnològica personal: especialitats, competències, recursos externs, itineraris, exercicis, projectes, evidències i recomanacions. Ha de continuar sent local-first, gratuïta, sense backend i sense enviar dades personals fora del navegador. També ha de poder créixer amb noves especialitats sense redissenyar-la.

## Decisions

### 1. Contingut educatiu separat de les dades personals

- El **contingut** (especialitats, competències, recursos, activitats, itineraris i preguntes de diagnòstic) es distribueix com a **paquets JSON versionats** a `public/content/`, llistats a `public/content/manifest.json`.
- Els paquets es carreguen en temps d’execució, es **validen estrictament** i es conserven en memòria. No es desen a IndexedDB ni formen part dels backups personals. Si es publica una versió nova, el progrés no es perd, perquè les dades personals només hi fan referència amb **identificadors estables**.
- El service worker cacheja els paquets perquè l’acadèmia funcioni offline.
- Els paquets són **dades no fiables**: no contenen HTML ni codi executable. Els textos es mostren amb la interpolació d’Angular (que escapa el contingut) i les URL han de ser `https:`. Els identificadors que no existeixen o les referències trencades fan fallar la validació del paquet.

### 2. Dades personals a IndexedDB (esquema v2)

Les taules existents es mantenen. La versió 2 afegeix:

| Taula              | Contingut                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `learnerProfiles`  | Objectius, especialitats d’interès, disponibilitat i itinerari actiu                                                  |
| `competencyClaims` | Nivell **declarat** per l’estudiant; l’historial només creix, mai se sobreescriu                                      |
| `evidence`         | Evidències d’aprenentatge; s’hi afegeix, no s’edita. Per corregir-ne una se’n registra una de nova que la substitueix |
| `resourceProgress` | Estat pendent, començat o completat de cada recurs                                                                    |
| `customResources`  | Recursos afegits per l’estudiant                                                                                      |
| `pathEnrollments`  | Itineraris començats                                                                                                  |
| `activityAttempts` | Intents d’exercicis, pistes consultades i resultat                                                                    |
| `projects`         | Projectes de portafolis                                                                                               |
| `studySessions`    | Sessions d’estudi                                                                                                     |

La migració v1→v2 només afegeix taules i no transforma les dades existents. Els **backups v1 continuen sent restaurables**: s’inspeccionen en una base temporal amb l’esquema v1, es validen i després es restauren a l’esquema v2. Les taules noves queden buides.

### 3. Domini independent d’Angular

La lògica educativa és TypeScript pur a `src/app/domain/`: nivells, càlcul del nivell verificat, graf de prerequisits, mancances, recomanacions, repàs i progrés d’itineraris. No importa Angular ni Dexie i es prova amb tests unitaris. Els serveis Angular (`src/app/platform/learning/`) només hi connecten la persistència i els Signals.

### 4. Model de competència i evidència

- Escala de nivells de 0 a 4 (sense coneixements, principiant, bàsic, intermedi i avançat), amb criteris observables per a cada nivell.
- Es distingeix entre: **contingut consultat**, **exercici completat**, **coneixement declarat**, **coneixement verificat** i **competència demostrada en un projecte**.
- El **nivell verificat** s’obté només a partir d’evidències verificables (exercicis avaluats, preguntes de diagnòstic i projectes). Completar un recurs no augmenta mai el nivell verificat.
- Una competència que no té evidència recent queda marcada per a **repàs**.

### 5. Recursos externs

El catàleg inicial s’ha investigat i verificat amb navegació web, i cada recurs inclou la data i les notes de verificació. L’aplicació **no cerca recursos en temps real**: no hi ha cap backend ni cap API. Qualsevol integració futura amb serveis externs anirà en un mòdul separat i opcional.

### 6. Exportació de coneixement

Les dades personals i el contingut es poden exportar en formats oberts (JSON i Markdown) amb exportadors purs. No hi ha cap dependència d’Obsidian.

## Conseqüències

- Afegir una especialitat vol dir afegir un paquet de contingut, sense canviar codi.
- Els paquets de contingut s’han de mantenir amb rigor: una referència trencada impedeix carregar-los, de manera que l’error es detecta als tests i a la compilació, no en temps d’execució davant de l’estudiant.
- El límit de ~10 MiB per text individual de `dexie-export-import` obliga a limitar la mida dels camps lliures (notes i reflexions).

## Notes d’implementació

- **Lectura reactiva**: `LearningRepository.observeSnapshot()` llegeix les nou taules d’aprenentatge en una sola transacció amb `liveQuery`; `LearningService` en deriva estats, llacunes, progrés i recomanacions amb `computed`. Les pàgines no guarden còpies de l’estat de la base.
- **Escriptures**: cada mètode del repositori valida el registre amb les mateixes funcions que la importació de backups i s’executa en una transacció. Les evidències només s’afegeixen; retirar-ne una crea un registre nou amb `supersedesId`.
- **Diagnòstic**: només es registren els nivells declarats que canvien i una pregunta ja encertada no torna a sumar pes.
- **Exercicis**: per completar-los cal marcar tots els criteris d’avaluació (autoavaluació honesta); veure la solució de referència rebaixa un nivell l’evidència. Els projectes necessiten enllaç i una reflexió d’almenys 20 caràcters.
- **Offline**: el grup `learning-content` del service worker precarrega `/content/**` amb hash, de manera que una versió nova del contingut arriba amb la nova versió de l’aplicació.
- **Verificació**: una prova Vitest valida els paquets publicats amb el validador real; les proves E2E cobreixen el flux principal, l’accessibilitat (axe-core, WCAG A/AA, temes clar i fosc) i l’absència de desbordament horitzontal a 375 px.
