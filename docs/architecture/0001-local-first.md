# ADR 0001: Persistència local-first

- **Estat:** Acceptada
- **Data:** 2026-10-31

## Context

El primer increment ha de funcionar sense backend, sense cost operatiu i sense enviar dades personals fora del navegador. També ha de permetre conservar i traslladar manualment les dades.

## Decisió

S’utilitza IndexedDB mitjançant Dexie 4.4.7, amb un esquema versionat i repositoris injectables observables amb `liveQuery`. La PWA només cacheja el shell; les dades funcionals continuen a IndexedDB. Les còpies completes s’exporten i restauren amb `dexie-export-import`, després d’una inspecció aïllada en una base temporal.

## Conseqüències

- L’aplicació funciona sense servidor i les dades romanen sota control de l’usuari.
- L’origen i les polítiques del navegador determinen disponibilitat, quota i persistència.
- La sincronització entre dispositius no existeix; cal exportar i restaurar manualment.
- Cada evolució d’esquema requerirà una nova versió Dexie i una política explícita de compatibilitat de backups.
