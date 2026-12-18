# Roadmap de EnCuenta

Qué se hace, en qué orden y por qué. `docs/ESTADO.md` dice dónde estamos hoy; este archivo dice a dónde vamos. Cuando una fase cambia de estado, se actualizan los dos.

Escrito el 2026-12-18. Cómo se ejecuta cada tarea (quién implementa, quién revisa): `docs/protocolo-agentes.md`.

## Las tres metas, en orden de prioridad

1. **La web sigue funcionando** hasta que la app de iOS esté publicada en la App Store. Recibe solo arreglos.
2. **La app de iOS queda completa, diseñada y sin errores**, y se publica.
3. **Cargar gastos deja de ser una tarea**: capturas, resúmenes de tarjeta y conexiones que cargan solas, con la persona confirmando.

Una regla atraviesa las tres: **toda regla de plata vive en la base** (ADR-020). Así un arreglo hecho una vez sirve para la web y para iOS al mismo tiempo, y la carga automática escribe por el mismo camino que la carga manual.

## Fase 0 — Ordenar la casa

Sin esto, lo demás se apoya sobre algo que no está verificado. Casi todo le toca a Nacho porque toca producción.

| # | Tarea | Quién | Estado |
|---|---|---|---|
| 0.1 | Aplicar 0062, 0063 y 0064 en ese orden, con la consulta del pie de cada una | Nacho | Pendiente (confirmado sin aplicar el 2026-12-18) |
| 0.2 | Con eso aplicado, recorrer en el simulador A pagar, Contar disponible y Borrar mi cuenta (con un usuario descartable), y en la web borrar un conteo que no sea el último (tiene que avisar) | Nacho + agente revisor | Pendiente |
| 0.3 | Revisar ADR-032 punto por punto y pasarla a Aceptada o corregirla | Nacho + orquestador | Pendiente |
| 0.4 | Mergear `feat/ios-app` a `main` (no cambia nada publicado en Vercel; deja una sola fuente de verdad) | Orquestador, con OK de Nacho | Pendiente, después de 0.1–0.3 |
| 0.5 | Rotar `CRON_SECRET` (se imprimió un fragmento el 2026-11-16) | Nacho | Pendiente |
| 0.6 | Decidir el cron de precios: cada hora (como corre) o una vez por día (como dicen los documentos) | Nacho | Pendiente |
| 0.7 | Activar la protección de contraseñas filtradas y cambiar la contraseña del usuario de prueba | Nacho | Pendiente |

## Fase 1 — Web en mantenimiento (permanente hasta el lanzamiento)

- Solo arreglos. Ninguna pantalla nueva, ningún rediseño.
- Un arreglo de una regla de plata se hace en la base, no en `src/lib`.
- Pendientes conocidos, de a uno cuando molesten: `get_top_categories` con «hoy» en UTC; `getInstruments()` sin `limit`.
- Se apaga cuando la app de iOS esté publicada y Nacho la use a diario. Quien use Android sigue con la web: apagarla requiere decidir antes qué pasa con esa gente.

## Fase 2 — Lo que la base todavía no tiene para iOS

La app nativa no puede calcular reglas de plata (ADR-020, ADR-023). Lo que falta, en el orden en que la app lo pide:

| # | Tarea | Fuente |
|---|---|---|
| 2.1 | La lista de Movimientos armada en la base: transferencias y repartos de un conteo en una sola línea | Paso 6 de la mudanza; hoy en `lib/movementList.js` |
| 2.2 | Inversiones: MEP y precios desde el servidor, ganancia realizada, foto del portafolio unificada con la curva, total en USD, ganancia por período | Pasos 8 a 12 de la mudanza |
| 2.3 | Deudas con moneda propia y préstamos en cuotas | ADR-030 |
| 2.4 | Tarjetas: día de cierre, compra con tarjeta en un pago | ADR-031 |
| 2.5 | Gasto cargado tarde frente a un conteo | ADR-027 / 029 |

Cada tarea sigue `docs/mudanza-reglas.md`: migración + test de paridad contra Postgres local + consulta de verificación al pie. Ninguna se aplica sin que Nacho la corra.

## Fase 3 — App de iOS completa

| # | Tarea |
|---|---|
| 3.1 | Probarla en el iPhone de Nacho, con su cuenta, una semana de uso real. Lo que aparezca entra acá como tarea |
| 3.2 | Pantallas que dependen de la fase 2, a medida que cada pieza llega a la base |
| 3.3 | Teclado propio en todos los campos de monto; notificaciones locales de vencimientos; apariencia; exportar datos |
| 3.4 | Que corra el workflow `.github/workflows/ios.yml` (nunca corrió) |
| 3.5 | Interacción: guardado optimista en todo lo que se pueda deshacer (ver «Ideas de diseño evaluadas») |

## Fase 4 — Diseño visual de la app nativa

En paralelo con la fase 2, porque es decisión y no código. La app ya usa componentes estándar de iOS y lee sus colores de `design/tokens.json`, así que cambiar la piel no obliga a rehacer la lógica (ADR-032 §2–3).

| # | Tarea |
|---|---|
| 4.1 | Decidir identidad: nombre visible, ícono, paleta (Pino o Lavanda) y tipografía de los montos. Hoy `design/decisiones.md` es un borrador sin validar |
| 4.2 | Resolver las contradicciones conocidas de `design/decisiones.md` (Inicio, rojo/coral, archivar, etiquetas) y marcarlo como validado |
| 4.3 | Aplicarlo: tokens, ícono, pantalla de arranque |
| 4.4 | Auditoría visual pantalla por pantalla, con capturas del simulador, por un agente que no la construyó |

## Fase 5 — Publicar en la App Store

| # | Tarea | Quién |
|---|---|---|
| 5.1 | Cuenta de Apple Developer (pago anual) | Nacho |
| 5.2 | Supabase en plan con backups antes de sumar usuarios | Nacho |
| 5.3 | Política de privacidad (incluye qué se manda a un proveedor de IA si la fase 6 ya está) y la etiqueta de privacidad de la App Store | Orquestador redacta, Nacho publica |
| 5.4 | TestFlight con 3 a 5 personas durante dos semanas | Nacho |
| 5.5 | Envío a revisión | Nacho |

Borrar la cuenta desde la app, que Apple exige, ya está escrito (0063).

## Fase 6 — Carga automática

Arranca cuando Nacho ya use la app de iOS a diario (fin de la fase 3); puede correr en paralelo con las fases 4 y 5. **Principio: la IA propone y la persona confirma.** Nada se guarda sin una pantalla de revisión, porque un gasto mal cargado en silencio es peor que uno que falta. Todo lo que entra usa el mismo contrato que la carga sin conexión (0060): `id` generado en el teléfono, `captured_at`, sin duplicados al reintentar.

En orden de valor sobre costo:

| # | Tarea | Por qué en este lugar |
|---|---|---|
| 6.1 | **Atajos de iOS (App Intents)**: «Cargar gasto» desde Siri, el botón de acción, el Centro de control o una automatización de Atajos. Con las tarjetas de Apple Pay, Atajos tiene un disparador «al pagar» que puede abrir la carga con el monto y el comercio | Barato, sin servidor, funciona sin conexión |
| 6.2 | **Compartir una captura** (comprobante de Mercado Pago, notificación del banco, ticket) a la app → una función del servidor la lee con un modelo con visión → lista de gastos propuestos → la persona confirma | Funciona con cualquier billetera o banco, sin depender de que nadie abra una API |
| 6.3 | **Resumen de tarjeta en PDF**: el mismo flujo de 6.2, con muchas filas, cruzado con las compras ya cargadas para no duplicar, y enganchado a `payment_cards` | Es el «me olvidé de cargar todo el mes» |
| 6.4 | **Reenvío de mails**: una dirección propia por usuario; Mercado Pago y los bancos mandan un mail por cada pago, y cada mail queda como un gasto propuesto, sin abrir la app | Es lo más pasivo, pero necesita un servicio de mail entrante |
| 6.5 | **Mercado Pago por API**: solo como prueba de una semana | Su API está pensada para vendedores (reportes de cuenta); no está claro que sirva para leer los consumos de una persona ni para conectar a otros usuarios. Si la prueba no lo confirma, se descarta |

Condiciones de toda la fase:
- La clave del proveedor de IA vive solo en el servidor (Edge Function), nunca en la app.
- Antes de 6.2 se escribe una decisión (ADR) con el modelo elegido, el costo estimado por captura, qué datos salen de la base y hacia dónde, y cuánto tiempo se guardan las imágenes (la propuesta es no guardarlas).

## Ideas de diseño evaluadas (2026-12-18)

De las tres capturas que trajo Nacho, para la app nativa. Varias ya están en el código: `swipeActions`, `refreshable`, `presentationDetents` y `redacted` aparecen en varias pantallas.

| Idea | Veredicto | Por qué |
|---|---|---|
| Esqueleto mientras carga | **Sí**, ya existe en dos pantallas; extenderlo a todas las que cargan de la red | En SwiftUI es un modificador (`.redacted(reason: .placeholder)`) |
| Brillo que recorre el esqueleto | No | Es CSS. Las apps de Apple no lo usan |
| Logo dibujándose como carga | No por ahora | No hay logo todavía (fase 4), y la pantalla de arranque de iOS tiene que ser estática |
| Barra de progreso arriba | No | Es un patrón de la web; en iOS no se navega cargando páginas |
| Interfaz optimista | **Sí, la más valiosa** | La carga ya genera el `id` en el teléfono (0060): guardar, confirmar un vencimiento o borrar puede verse al instante y deshacerse si la base lo rechaza (fase 3.5) |
| Hoja desde abajo con dos alturas | Ya está | `presentationDetents` |
| Deslizar para borrar con «Deshacer» | **Sí, con cuidado** | El deslizamiento ya está. El aviso «Deshacer» en vez de la confirmación vale para un gasto común; no para borrar un conteo ni nada que arrastre otras filas, que sigue pidiendo confirmación |
| Tirar hacia abajo para recargar | Ya está | `refreshable` |
| Deslizar hacia abajo para cerrar | Ya está | Lo hace iOS solo en las hojas |
| Botón flotante que se abre en menú | No | No es un patrón de iOS; la carga va en la barra o en un botón de la barra de pestañas |
| GSAP, Lenis, Paper Shaders | No | Son bibliotecas de la web, y la web no se rediseña (fase 1) |
| Taste Skill | No | Reglas de estilo para frontends web (React, Tailwind) |
| Impeccable | Ya instalada | Sirve para criticar capturas de la app (fase 4.4), aunque está pensada para la web |

## Herramientas evaluadas (2026-12-18)

| Herramienta | Veredicto | Por qué |
|---|---|---|
| «understanding-map» y otros mapas de código (context-map, repo-map, cartographer) | No | El «Mapa del proyecto» de `CLAUDE.md` ya cumple esa función, mantenido a mano. Lo que más ahorra tokens acá son consignas que dicen qué archivos leer, no un mapa general. Las cifras de ahorro que publican son de sus autores |
| Modern Web Guidance (equipo de Chrome) | No por ahora | Es para construir web con APIs modernas; la web está en mantenimiento. Reconsiderar si se reescribe |
| Modelo «Elephant-Goldfish» | **Sí como método, sin instalar nada** | La idea: una sesión larga con todo el contexto (el elefante) y revisores sin historia (los peces) que miran el trabajo en frío. Es exactamente la regla «quien construye no revisa», y la skill `flota` ya la aplica. Está en `docs/protocolo-agentes.md` |
| MiroFish | No | Es un simulador de predicción con muchos agentes (ciencias sociales, mercados). No tiene relación con construir esta app. Además, algunas versiones de la skill están marcadas con alertas de seguridad |
| Skills de Xcode (`xcrun agent skills export`) | **Sí, recomendada** | Son las guías de Apple para SwiftUI y para adaptar las apps a otros tamaños de pantalla. Le sirven al agente que implementa iOS. Se exportan una vez; Nacho decide si correrlo |
| `flota` (ya instalada) | **Sí** | Es el ejecutor de cada fase: Opus orquesta, Sonnet implementa en worktrees y otro Sonnet revisa |

## Decisiones pendientes de Nacho

1. ADR-032, punto por punto (fase 0.3).
2. Cron de precios: cada hora o una vez por día (0.6).
3. Identidad visual: paleta, ícono y nombre visible (4.1).
4. Qué pasa con quien use Android cuando se apague la web.
5. Proveedor de IA para la fase 6, y si las capturas se guardan o no.
6. Las que ya estaban anotadas: pago parcial o mínimo del resumen; percepción de consumos en dólares; si «Deudas» deja de ser un mundo propio; grupos 6 a 8 de la capa 1 y la capa 2.
