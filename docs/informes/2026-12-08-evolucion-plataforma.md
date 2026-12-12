# Informe: evolución completa de DevPath Academy

- **Fecha:** 2026-12-08
- **Rama:** `feat/learning-platform`, creada desde `main` en `2cfc6ce`
- **Estado:** funcionalidad principal implementada y verificada con pruebas automáticas. No se ha hecho una revisión visual manual en el navegador, y **el proyecto no está completo**: los pendientes están en la sección 2.

---

## 0. Trabajo previo (ya integrado en `main`)

Antes de esta fase se corrigieron errores críticos en la rama `fix/backup-restore-zoneless`. Se integraron con el PR atpdev17/devpath-academy#1 (merge `2cfc6ce`) y después se borró la rama:

- **Restauración de backups:** se hace en una única transacción, con rollback completo y eliminación de la base temporal.
- **Perfil de desarrollador:** formularios corregidos para el modo zoneless (Signals y `ngModel`).
- **Exportación:** límite de 50 MiB; si se supera, se rechaza con un error `file-too-large`.
- **Requisitos:** `engines` exige Node ≥ 24 y npm ≥ 11.
- **Pruebas E2E con Playwright (Chromium):** restauración, rollback, eliminación de bases temporales y backups grandes.

---

## 1. Funcionalidades implementadas

| Área               | Qué hace                                                                                                                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Diagnóstico**    | 3 pasos: perfil (objetivos, objetivo profesional, especialidades, horas por semana, duración de sesión), autoevaluación de cada competencia del 0 al 4 con criterios observables, y preguntas corregidas automáticamente con explicación. Las respuestas incorrectas nunca bajan un nivel.                                                                           |
| **Especialidades** | Desarrollo de software y Ciberseguridad están activas. Las 10 restantes (sistemas, cloud, DevOps, bases de datos, ingeniería de datos, IA, ML, redes, QA y arquitectura) están definidas como «próximamente».                                                                                                                                                        |
| **Competencias**   | 44 competencias. Cada ficha incluye objetivos, prerrequisitos obligatorios y recomendados, criterios de los niveles 1 a 4, evidencias requeridas, criterios de dominio, nivel declarado frente a verificado, aviso de repaso, historial de evidencias, recursos y actividades.                                                                                       |
| **Itinerarios**    | 8 de catálogo, un general, dos de especialización y uno de carrera por especialidad. También se generan itinerarios de refuerzo a partir de tu estado, y puedes crear itinerarios personalizados. Cada itinerario calcula las carencias (incluidos los prerrequisitos transitivos), el progreso y los siguientes pasos. Los prerrequisitos recomendados no bloquean. |
| **Recursos**       | 83 recursos reales con filtros (especialidad, nivel, coste, idioma, tipo, estado y competencia) y búsqueda. Cada recurso tiene un estado propio (pendiente, empezado o completado). Puedes añadir, editar y borrar recursos propios.                                                                                                                                 |
| **Práctica**       | 73 actividades (ejercicios y proyectos) con pistas progresivas, criterios de autoevaluación, solución de referencia tras confirmar, historial de intentos y opción de añadir el proyecto al portafolio.                                                                                                                                                              |
| **Portafolio**     | Proyectos con estado, tecnologías, competencias, enlaces y reflexión. Para completar un proyecto hacen falta un enlace y una reflexión de al menos 20 caracteres.                                                                                                                                                                                                    |
| **Progreso**       | Estadísticas reales, competencias trabajadas, cronología de evidencias con retirada justificada, sesiones de estudio y exportación a Markdown o JSON.                                                                                                                                                                                                                |
| **Inicio**         | Siguientes pasos recomendados, itinerario activo y progreso. Solo muestra datos reales y conserva las tarjetas de perfil y de almacenamiento que ya existían.                                                                                                                                                                                                        |
| **Interfaz**       | Navegación lateral y móvil, modo claro y oscuro, estados de carga, error y vacío. Diseño accesible (WCAG A/AA comprobado con axe) y responsive hasta 375 px.                                                                                                                                                                                                         |
| **Offline**        | El service worker precarga el contenido educativo (`/content/**`).                                                                                                                                                                                                                                                                                                   |

### Reglas de verificación de competencias

Completar un recurso **no** equivale a dominar una competencia. Cada tipo de evidencia tiene un peso:

| Evidencia                                   | Peso |
| ------------------------------------------- | ---- |
| Contenido consultado o declaración propia   | 0    |
| Respuesta correcta en el diagnóstico        | 1    |
| Ejercicio con todos los criterios cumplidos | 2    |
| Proyecto con enlace y reflexión             | 3    |

Requisitos por nivel:

| Nivel | Requisito                                            |
| ----- | ---------------------------------------------------- |
| 1 y 2 | Peso total ≥ 2                                       |
| 3     | Peso total ≥ 4, con al menos un ejercicio o proyecto |
| 4     | Peso total ≥ 6, con al menos un proyecto             |

Otras reglas:

- Si consultas la solución antes de acabar, la evidencia baja un nivel.
- Las evidencias no se editan: retirar una crea un registro nuevo (`supersedesId`).
- Repetir el diagnóstico no duplica el peso de las preguntas ni repite declaraciones que no han cambiado.

---

## 2. Pendientes y funcionalidades no implementadas

- **Especialidades sin contenido:** las 10 especialidades previstas no tienen competencias, actividades ni preguntas.
- **Verificación de ejercicios y proyectos:** se basa en una autoevaluación honesta del alumno; solo las preguntas del diagnóstico se corrigen automáticamente.
- **Integración con Obsidian:** no existe; solo hay una exportación en Markdown compatible. No se ha tocado la carpeta de Obsidian.
- **Recordatorios y notificaciones de estudio:** no hay.
- **Búsqueda en línea de recursos:** no hay, por decisión: el catálogo es local y verificado.
- **Idiomas:** la interfaz solo está en catalán.
- **Pruebas de páginas:** no hay pruebas de componente de las listas de itinerarios, práctica y portafolio. Quedan cubiertas por las pruebas E2E y de accesibilidad.
- **Revisión visual manual:** no se ha hecho en navegadores reales distintos de Chromium.

---

## 3. Arquitectura final

```
src/app/
  domain/            TypeScript puro, sin Angular
    levels.ts, content-model.ts, learner-model.ts
    competency-status.ts   nivel verificado y efectivo, repaso
    path-engine.ts         carencias, progreso, recomendaciones, ciclos
    content-validation.ts  validación de paquetes y del manifiesto
    learner-validation.ts  validación de datos personales
    exporters.ts           Markdown y JSON
  platform/
    learning/        ContentCatalogService, LearningRepository, LearningService (Signals)
    storage/         Dexie, esquemas v1 y v2, repositorios
    backup/          exportación, inspección y restauración de las versiones v1 y v2
    browser/         tema, cuota y persistencia
  features/          inicio, perfil, datos, y learning/* (11 páginas)
  shared/            etiquetas y componentes (LearningState, LevelMeter)
public/content/      manifest.json y 4 paquetes versionados
```

Decisiones principales, documentadas en `docs/architecture/0002-learning-platform.md`:

- **Local-first:** no hay backend, cuentas, analítica ni llamadas a APIs externas.
- **Contenido separado de los datos personales:** los paquetes se validan en tiempo de ejecución, se guardan solo en memoria y no van en los backups. Los datos personales hacen referencia al contenido mediante identificadores inmutables, así que actualizar el contenido no hace perder el progreso.
- **Dominio desacoplado de Angular:** se puede probar sin TestBed.
- **Seguridad:**
  - no se usa `innerHTML`;
  - las URL del contenido solo pueden ser HTTPS y sin credenciales, y los enlaces propios solo http o https;
  - los enlaces externos llevan `rel="noopener noreferrer"`;
  - se rechazan los caracteres de control y se limitan los tamaños;
  - los paquetes no pueden ejecutar código.

---

## 4. Modelo de datos

**Contenido** (`content-model.ts`):

| Entidad              | Contiene                                                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Specialty`          | Áreas, avisos y estado (activa o prevista)                                                                             |
| `Competency`         | Nivel 0–4, objetivos, prerrequisitos, `levelCriteria`, evidencias requeridas, criterios de dominio y `reviewAfterDays` |
| `Resource`           | Proveedor, coste, idiomas, tipo, limitaciones, `verifiedAt` y disponibilidad                                           |
| `Activity`           | Ejercicio o proyecto, con enunciado, pistas, criterios, solución y resultado de portafolio                             |
| `LearningPath`       | Objetivos por competencia, proyectos, prerrequisitos, criterios de finalización y horas estimadas                      |
| `DiagnosticQuestion` | Pregunta, opciones, respuesta correcta y explicación                                                                   |

**Datos personales** (IndexedDB, esquema v2):

| Tabla                                                      | Contenido                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| `profiles`, `settings`, `backupRecords`, `contentVersions` | Tablas originales de v1                                       |
| `learnerProfiles`                                          | Objetivos, especialidades, disponibilidad e itinerario activo |
| `competencyClaims`                                         | Niveles declarados (historial)                                |
| `evidence`                                                 | Evidencias (solo se añaden, nunca se editan)                  |
| `resourceProgress`                                         | Estado de cada recurso                                        |
| `customResources`                                          | Recursos propios                                              |
| `pathEnrollments`                                          | Itinerarios iniciados                                         |
| `activityAttempts`                                         | Intentos de actividades                                       |
| `projects`                                                 | Proyectos del portafolio                                      |
| `studySessions`                                            | Sesiones de estudio                                           |

---

## 5. Recursos y fuentes

- **Catálogo:** 83 recursos; 76 gratuitos y 7 parcialmente gratuitos (freemium), con notas sobre el coste.
- **Verificación:** se investigaron el 2026-12-08 en las webs oficiales y luego se comprobó cada URL por HTTP. 82 respondieron 200; Linux Journey devolvió 403 a la comprobación automática.
- **Marcados como no verificados (3):**
  - _Introduction to Cybersecurity_ (Cisco)
  - _Linux Journey_
  - _Mess with DNS_
- **Proveedores principales:**
  - Documentación oficial: OWASP, MDN, Angular, Laravel, Microsoft Learn, NIST, PostgreSQL, web.dev, Docker, PHP, TypeScript, Sass y W3C WAI.
  - Cursos y ejercicios: Harvard CS50, Exercism, freeCodeCamp, The Odin Project y javascript.info.
  - Ciberseguridad: PortSwigger, OverTheWire, Cryptopals, TryHackMe, Hack The Box, CyberDefenders, Blue Team Labs, MITRE, CISA, FIRST, Wazuh y Wireshark.
- **Lo que no se ha hecho:** no se han inventado URL, precios ni características. Cuando no se pudo confirmar un dato, está marcado.
- **Ciberseguridad:** toda la práctica ofensiva se limita a laboratorios propios o a plataformas autorizadas, y cada actividad empieza fijando un alcance por escrito. En el contenido solo aparecen IP privadas y `example.com`.

---

## 6. Migraciones y compatibilidad

- **v1 → v2:** solo añade 9 tablas y conserva todos los datos que ya existían (probado).
- **Backups:** se aceptan los de v1 y v2, comprobando que el esquema de cada tabla coincide exactamente con su versión.
  - Restaurar un backup v1 deja vacías las tablas de aprendizaje.
  - Los datos de aprendizaje se validan antes de importarlos.
- **Paquetes de contenido:** las versiones que la app carga se registran en `contentVersions`, una sola vez por versión.

---

## 7. Pruebas ejecutadas y resultados

Todas se han ejecutado realmente en esta sesión. Resultado final:

| Verificación                | Resultado                                                  |
| --------------------------- | ---------------------------------------------------------- |
| `npm run typecheck`         | 0 errores                                                  |
| `npm run test:run` (Vitest) | **18 ficheros, 78 pruebas, todas superadas**               |
| `npm run format:check`      | Correcto                                                   |
| `npm run build`             | Correcto; bundle inicial de 409 kB (115,6 kB transferidos) |
| `npx playwright test`       | **48 pruebas, todas superadas**                            |
| `npm audit --omit=dev`      | 0 vulnerabilidades en producción                           |

**Cobertura de las pruebas unitarias:**

- Reglas de verificación, carencias y recomendaciones.
- Validación de contenido y de datos personales.
- Persistencia del repositorio y carga del catálogo.
- Migración v1 → v2 y restauración de backups v1 y v2.
- Exportadores.
- Integridad de los paquetes publicados, validados con el validador real.
- Pruebas de componente de diagnóstico, competencias, itinerarios, recursos, actividades y progreso.

**Cobertura de las pruebas E2E:**

- El flujo completo: diagnóstico, inscripción, ejercicio y progreso persistente tras recargar.
- Accesibilidad con axe-core en las 13 rutas, en modo claro y oscuro.
- Ninguna página se desborda en horizontal a 375 px.
- El catálogo carga en menos de 3 s.
- Las pruebas de backup y de perfil que ya existían.

**Errores reales que encontraron las pruebas y que se corrigieron:**

- En 8 competencias de Ciberseguridad, los datos estaban en los campos equivocados.
- El nombre accesible del logo no coincidía con su texto visible.
- El contraste de los avisos en modo claro era insuficiente.
- La página de Progreso se desbordaba en horizontal en el móvil.
- El diagnóstico duplicaba las declaraciones al repetirlo.

---

## 8. Commits (`main..feat/learning-platform`)

```
2cc0bfd chore: normalize line endings and document learning platform architecture
5a6ac65 feat(domain): add competency model, content validation and schema v2
10203f2 feat(learning): add content loader, learning repository and progress service
45dca13 feat(content): add specialties and verified resource catalogue
b69352b feat(content): add software development and cybersecurity packages
cf5504d fix(learning): record only changed declarations when repeating the diagnostic
7bb31e9 feat(ui): add learning navigation, shared components and dashboard
cd47cb3 feat(ui): add diagnostic, catalogue, paths, practice, portfolio and progress pages
3544591 feat(pwa): precache learning content and test exporters
f5d2782 test(e2e): add learning flow, accessibility and responsive checks
df351d2 docs: document the learning platform
```

En total, 73 ficheros modificados, con unas 19.300 líneas añadidas (la mayor parte es contenido educativo en JSON). Además está el commit de este informe.

---

## 9. Problemas conocidos

- Hay vulnerabilidades en las dependencias de desarrollo (herramientas de build y test). No afectan a la aplicación publicada.
- Algunos commits intermedios no compilan por separado: los estilos y el HTML del menú están en un commit posterior al de la navegación. La rama completa sí compila. Solo es relevante si se usa `git bisect`.
- Un único texto no puede superar unos 10 MiB, por un límite de la importación de backups. Por eso los campos libres están limitados a 20.000 caracteres.
- Los precios y condiciones de los recursos externos pueden cambiar después del 2026-12-08.

## 10. Limitaciones

- Los datos están ligados al navegador y al origen. Si borras los datos del sitio o usas el modo privado, se pierden, así que conviene hacer backups.
- No hay sincronización entre dispositivos.
- Los enlaces externos necesitan conexión; el contenido de la app funciona sin ella.

## 11. Instrucciones de uso

```powershell
npm.cmd install
npm.cmd start
```

1. Abre `http://localhost:4200`.
2. Ve a **Diagnòstic** (diagnóstico): rellena tu perfil, autoevalúate y responde las preguntas.
3. En **Itineraris** (itinerarios), inscríbete en un itinerario y actívalo.
4. Sigue los **siguientes pasos** que te propone la página de inicio: ejercicios en **Pràctica** (práctica) y recursos en **Recursos**.
5. Registra tus proyectos en **Portafolis** (portafolio) y tus sesiones de estudio en **Progrés** (progreso).
6. Haz backups periódicos desde **Dades i backups** (datos y backups).

Validación completa:

```powershell
npm.cmd run typecheck; npm.cmd run test:run; npm.cmd run build; npm.cmd run format:check; npm.cmd run e2e
```
