# CLAUDE.md

Proyecto: web estática (Next.js + TypeScript, como `educacion-ccaa`) con datos oficiales de criminalidad por CCAA.
Auditoría completa y decisiones D1-D8 (aprobadas el 3/12/2026): `NOTES.md`. Leerla antes de tocar datos.

## Reglas de datos (obligatorias)

- Solo cifras oficiales, generadas por scripts desde `datos-originales/` (nunca a mano). Cada cifra: unidad, periodo,
  territorio, fuente con enlace, estado (provisional / consolidado / definitivo) y fecha de captura.
- **Tres universos que no se suman ni se comparan como si fueran lo mismo:** hechos conocidos (Interior),
  detenciones e investigados (Interior; actuaciones, no personas; presunción de inocencia) y población condenada (INE;
  año de inscripción, lugar = órgano que condena, no residencia).
- **Rupturas de serie** (regla del propietario): todo cambio de cobertura, ley o clasificación va en
  `src/data/rupturas.json` con el texto literal de la fuente y su enlace. La web lo marca en el gráfico y junto a la
  cifra; si dos años no son comparables lo dice y **no calcula la variación** entre ellos. No explicar saltos por
  nuestra cuenta. Interior no marca ausencias: un hueco de cobertura aparece como cifra baja.
  Conocidas: Ertzaintza investigados desde 2025 (País Vasco ×5); Mossos desde 2020 (robos, homicidios, extranjeros);
  estafas informáticas Mossos/Ertzaintza desde 2015; esclarecidos sin Ertzaintza; tabla 03009 sin Mossos hasta 2019;
  reforma penal 2015 (faltas); LO 10/2022 (delitos sexuales); 2020 pandemia.
- Erratas de la fuente: «Nota sobre los datos» (p. ej., nota de 03009 dice Ertzaintza «a partir de 2024»; los datos y
  las demás tablas dicen 2025).
- España = total oficial, nunca media de CCAA. Ceuta y Melilla aparte. «En el extranjero» y «Desconocida» aparte.
- Tipologías: guardar código y nivel; no sumar padres e hijos. Las 44 del Portal ≠ las 13 del Balance ≠ las del INE.
- 2025 Interior: Portal (consolidado) es el dato principal; Balance trimestral, bloque aparte «provisional» (D1).
- Denominadores: reproducir el oficial. INE = población residente a **1 de julio** (ECP 56938 nacional, 59238 CCAA;
  reproduce 20/20 tasas). Interior = población a **1 de enero**. La fecha del denominador se muestra con la tasa.
- Nacionalidad: nunca país × delito × CCAA (no existe). Detenciones: recuento y % (sin tasas, D3); «No extranjeros
  (cálculo propio: total − extranjeros)» (D2). Tasas por nacionalidad solo con condenas INE, nacional (D4).
  Ajuste edad-sexo solo nacional (D5). Sin rankings de nacionalidades ni lenguaje causal.
- Recuentos pequeños (cálculo propio): aviso si N < 20 o P < 5.000; sin tasa si N < 5 o P < 1.000.

## Fuentes (descarga por script)

- Interior PX: `https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/files/_px/es/px/DatosN/l0/NNNNN.px?nocab=1`
  (impares CCAA, pares provincias). La portada del portal devuelve «Error 403» con código 200: tratar como fallo.
  interior.gob.es tiene Cloudflare: solo en local / recordatorio.
- INE API: `https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{id}` (filtros `tv=variable:valor`).

## Comandos

- `python scripts/descargar.py`, `python scripts/extraer_*.py`. En PowerShell, `npm.cmd` / `npx.cmd`.

## Estado (3/12/2026) y siguiente paso

Rama `fase1-datos` (no unida a `main`):
- Hecho: `descargar.py`, `comun.py` (lector PX, códigos de territorio), `extraer_interior.py` (7 tablas, con
  comprobaciones y D2), `extraer_ine.py` (condenados adultos/menores, delitos por CCAA y tasas por 1.000 con la
  población a 1 de julio; se para si no reproduce las 5 tasas nacionales y las 20 por CCAA de la nota del INE de 2025),
  `src/data/rupturas.json` (7 rupturas con texto literal de la fuente).
- Pendiente fase 1, en este orden:
  1. Armazón web copiando `educacion-ccaa` (Next.js 16 estático, `ui.ts`, `esqueleto.ts`, `plegable()`, mapa IGN
     `mapa-ccaa.json`) y adaptar `datos-app.ts` a `src/data/observaciones/{interior,ine}.json`.
  2. Partir `interior.json` (11 MB) por dataset y cargarlo a demanda.
  3. Fichas de indicador (`src/data/indicadores/*.json`) y avisos junto a cada cifra; rupturas marcadas en los
     gráficos; variación no calculada si cruza una ruptura con `comparable_con_anteriores: false`.
  4. Balance trimestral (PDF, provisional) en bloque aparte (D1).
  5. Tests (vitest): totales, rupturas, ausencia vs cero, división por cero, tasas publicadas.
  6. Vigilante de fuentes (CREATION-DATE de los PX, último año de la API del INE, nuevo Balance).
