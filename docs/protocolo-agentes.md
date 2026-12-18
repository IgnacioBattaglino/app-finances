# Protocolo de agentes

Cómo se ejecuta cada tarea de `docs/ROADMAP.md`. Decidido por Nacho el 2026-12-18.

## Roles

| Rol | Quién | Hace | No hace |
|---|---|---|---|
| Orquestador | La sesión principal, con Nacho | Decide, escribe consignas, revisa diffs, integra, actualiza `ESTADO.md` | Escribir código de producto |
| Implementador | Subagente **Sonnet 5.5, esfuerzo medio** (`model: "sonnet"`, `effort: "medium"`) | Una tarea, en su worktree, con sus tests | Revisar su propio trabajo como si fuera la verificación final, tocar archivos que no le asignaron, commitear en `main` |
| Revisor | **Otro** subagente Sonnet 5.5, esfuerzo medio, nuevo, sin historia | Lee la consigna y el diff en frío, corre las verificaciones él mismo, busca errores | Arreglar lo que encuentra |
| Arreglo atascado | Opus, solo después de dos rondas fallidas | — | — |

**El que construye nunca es el que audita** (el método «elefante y pez»: el que construye tiene todo el contexto; el que audita no tiene ninguno, a propósito). El revisor no recibe el informe del implementador hasta haber formado su propio juicio sobre el diff.

Para las reglas de plata (migraciones), los casos del test de paridad los escribe el orquestador en la consigna, antes de implementar. El implementador no elige contra qué se lo mide.

La mecánica (olas, worktrees, informes, rondas de arreglo) es la de la skill `flota`. Este archivo agrega lo propio de este repo.

## Consigna de implementación (plantilla)

Cada consigna es autocontenida. Un agente que solo lee esto tiene que poder hacer la tarea sin adivinar.

```
Proyecto: EnCuenta (finanzas personales). Repo: <ruta del worktree>.
Tarea: <una oración con el resultado observable>.

Leé antes de empezar, y nada más que esto:
- CLAUDE.md (reglas del repo)
- <archivos exactos>

Archivos que podés tocar: <lista cerrada>. Cualquier otro: no.
Contratos que consumís / exponés: <firmas exactas, nombres de columnas, de RPC>.

Hecho significa:
1. <criterio verificable>
2. <criterio verificable>

Verificación que corrés antes de terminar: <comandos exactos, ej. npm test -- src/lib/x.test.js; npm run lint; xcodebuild test ...>.

Prohibido: aplicar migraciones a Supabase; leer o imprimir .env y .env.test.local;
escribir credenciales; commitear en main; lanzar otros agentes; cambiar reglas de plata en el cliente.

Al terminar: commit en tu rama (Conventional Commits, en inglés), informe en <ruta>, y devolvé solo:
ESTADO (HECHO / HECHO_CON_DUDAS / FALTA_CONTEXTO / BLOQUEADO), rama y commits, tests en una línea, dudas.
```

## Consigna de revisión (plantilla)

```
Sos revisor. No construiste esto y no tenés que defenderlo.
Consigna original: <ruta>. Diff: <ruta del paquete, git diff -U10 base..rama>.
1. Corré vos las verificaciones de la consigna. Copiá la salida real.
2. ¿Cumple cada criterio de «Hecho»? Sí/no por criterio, con la línea que lo prueba.
3. Errores concretos por gravedad: bugs, casos borde (moneda, cero, fecha límite, sin conexión),
   tests que pasarían aunque el código esté mal, reglas de CLAUDE.md rotas.
4. No arregles nada. No opines de estilo si no rompe una regla del repo.
Devolvé: VEREDICTO (APROBADO / CAMBIOS), lista de hallazgos, salida de las verificaciones.
```

## Lo que el orquestador hace siempre

- Antes de creer un «HECHO»: `git status`, `git diff --stat` y leer el diff. Un reporte no prueba nada.
- Correr la suite completa una vez por ola sobre la rama integrada.
- Nunca: aplicar migraciones a producción, mergear a `main`, subir a `origin`, publicar. Eso lo decide Nacho.
- Al cerrar la sesión: `ESTADO.md` y la fase correspondiente de `ROADMAP.md`.

## Qué no se delega

- Las decisiones de producto y de diseño (se toman con Nacho y quedan en `docs/decisiones/`).
- Las consignas de las migraciones de plata: las escribe el orquestador con los casos de prueba.
- Cualquier cosa con la cuenta real de Nacho o con datos reales.
