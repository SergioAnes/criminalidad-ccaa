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
  Conocidas: Ertzaintza investigados desde 2025 (País Vasco ×5); Ertzaintza detenciones por homicidios consumados desde 2016;
  Mossos desde 2020 (detenciones: toda la tabla; hechos y esclarecidos: solo las tipologías que cita cada nota);
  estafas informáticas Mossos/Ertzaintza desde 2015; esclarecidos sin Ertzaintza; tabla 03009 sin Mossos hasta 2019;
  reforma penal 2015 (faltas; «otros contra las personas» y «otros contra la libertad», 2015 año de transición);
  LO 10/2022 (delitos sexuales); 2020 pandemia.
  Saltos observados que la fuente no marca (`origen: "observado"`, se muestran con la cifra, sin causa): detenciones
  2010→2011 (todas salvo Cataluña y País Vasco); hueco de 2020 en robos en vehículos de Cataluña; robos en vehículos del
  País Vasco (no comparables con otras comunidades). `cobertura_incompleta` («antes»/«durante») marca los años en que una
  comunidad no se compara con las demás: rayado en el mapa y en la comparación, sin puesto y fuera de los tramos.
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
- Tests: ejecutar vitest desde `C:\Proyectos\...` (unidad en mayúscula); con `c:\` falla con «reading 'config'».

## Estado (4/12/2026) y siguiente paso

Publicada en https://criminalidad-ccaa.vercel.app (main, 3/12/2026). `vercel.json` declara `framework: nextjs`: el proyecto
se importó cuando main no tenía web y Vercel lo tomó como «Other» (portada 404); no añadir `outputDirectory` (falla). Flujo de datos: `descargar.py` → `extraer_interior.py` / `extraer_ine.py` / `extraer_balance.py`
(→ `src/data/observaciones/`, con comprobaciones) → `preparar_web.py` (→ `public/datos/indice.json` + un JSON por
indicador, cargado a demanda) → `npm run build`.
- Web (`src/components/App.tsx`, React cliente; reglas puras en `src/lib/reglas.ts`): vistas Datos / Último trimestre (provisional) / Tu comunidad /
  Cómo leer los datos, estado en `#hash`. Mapa solo con tasa o %; Ceuta y Melilla fuera de los tramos; ranking sin
  puestos en «por país»; evolución con rupturas (rojo = no comparable); variación no calculada si cruza una ruptura
  `comparable_con_anteriores: false` (en tipologías, la ruptura afecta al grupo, sus hijos y al total); tabla + CSV.
- Probado en Chrome (puppeteer-core en carpeta temporal): 8 vistas sin errores (los 404 son de Vercel Analytics).
- La portada rediseñada y el detalle territorial de un indicador están publicados en main (`03494d8`).
- Seguimiento por bloques:
  1. Hecho: tests (`npx.cmd vitest run`, 46): rupturas, variación, cifras publicadas INE e Interior, coherencia.
  2. Hecho y publicado (main, 3/12/2026): Balance trimestral en pestaña aparte «Último trimestre (provisional)», desde el
     PC-Axis del Portal (no hace falta el PDF): `descargar.py balance` localiza el último trimestre en la página de
     Balances; `extraer_balance.py` comprueba sumas y la variación de la fuente. Con base cero la fuente da 100,0 %:
     se muestra «no calculable». Sin tasas ni mezcla con los datos anuales.
  3. Fichas y resumen territorial aprobados para producción el 4/12/2026 (implementación `4754bf1`).
     Los diez indicadores anuales tienen definición oficial resumida con enlace al PDF, alcance y límites.
     `python scripts/descargar.py metodologia` archiva seis documentos oficiales con su huella en el manifest.
     `preparar_web.py` requiere esos originales y genera también `public/datos/resumen.json` desde los totales
     de cada serie. «Tu comunidad» muestra los recuentos del mismo año en tres grupos, con unidad, territorio,
     fecha de captura, estado, enlaces, avisos y acceso al detalle. Fuera de cobertura indica «Sin dato».
     La tabla 05001 identifica una ampliación de cobertura en 2015 que afecta a Cataluña, País Vasco y España.
     Se bloquea su variación interanual al cruzar el cambio. Verificación: 25 pruebas, build y revisión de las
     diez fichas en Chrome a 1366 y 390 píxeles, sin desbordamiento horizontal.
  4. Fase 2. Hecho y publicado (4/12/2026): detenciones e investigados de 14 a 17 años (03003): total, extranjera y
     española (publicada por Interior; no es cálculo propio), por tipología, sin tasas (D3), % del total de menores.
     Ruptura nueva: Ertzaintza, detenciones por homicidios consumados desde 2016; las rupturas de una subtipología
     bloquean también sus grupos padre.
     D5 hecho y publicado (4/12/2026): en «Condenados», tabla nacional de tasa bruta y ajustada por edad y sexo
     (estandarización directa; INE 25645 × 56938 a 1 de julio; estándar = población residente de 18+ del mismo año;
     Extranjera = Total − Española por celda porque los grupos UE no están completos en todos los años; se comprueba
     con 25704). Pendiente: victimizaciones.
  5. Mejoras de lectura (4/12/2026): comparabilidad entre comunidades (rayado), «Cómo leer los datos» con claves, ejemplos
     calculados desde los JSON (ninguna cifra a mano) y glosario; frase «Cómo se lee» junto al dato. Ejes con valores
     redondos (`ejeRedondo`), avisos del territorio abiertos, gráfico bruta/ajustada, nombres cortos en los botones
     (`CORTOS`). El % de esclarecimiento se descartó (NOTES.md 2.4.1).
  7. Textos (4/12/2026): pestaña del Balance con su periodo («2026 hasta junio (provisional)») y aviso si el Balance
     tiene más de 120 días; notas técnicas plegadas (detalles del denominador, definición oficial, cambios de serie,
     avisos de las tarjetas); fuente sin fecha en las tarjetas de «Tu comunidad» (la fecha va una vez arriba).
  6. `public/og.png` (1200x630, vista previa al compartir): `python scripts/generar_og.py` la rehace con el mapa de
     infracciones por 1.000 habitantes del último año (mismos tramos que la web; necesita Chrome). Rehacerla tras
     actualizar datos. Vigilante de fuentes: aparcado.
  8. «Comparar años» (4/12/2026, como en sanidad-ccaa): en «Datos», botón «Un año / Comparar años» con «Desde» y «Hasta»
     (`desde` en la URL). Mapa y comparación muestran el cambio de cada comunidad: % en número y tasa, puntos en «% del
     total» (`cambioEntre`). Sin cálculo si entre ambos años hay una ruptura no comparable (aunque los extremos estén
     lejos), si falta dato o si el recuento es < 5; † si < 20. Cobertura incompleta en cualquiera de los dos años: rayado,
     sin puesto. Colores divergentes (azul baja, naranja sube, gris sin cambio; ningún color valora); tono oscuro desde
     `umbralCambio` (valor redondo más cercano a la mediana del cambio absoluto). Año inicial por defecto: el primero
     comparable para España (`primerAnioComparable`). Tarjetas, «Cómo se lee» y tabla usan ese año; la evolución
     sombrea el periodo.
  9. Gráficos (4/12/2026): cambios de serie en color con su año encima (rojo oscuro `#b42318` = no comparable; ámbar
     `#b7791f` = con cautela; distintos del naranja de la comunidad y del azul de España). Con «Número», la comunidad y
     España van juntas como índice (año base = 100: el inicial de «Comparar años» o el primero con dato de ambas; cifra
     real en cada punto); nunca dos ejes. Sin año común: dos gráficos. Periodo cerrado (`hasta`, p. ej., 2020): franja
     sobre ese año, no dos rayas. Si un dato no tiene mapa, el panel lo dice,
     explica el motivo y ofrece la alternativa (tasa, %, «Comparar años»).
  10. «Tu comunidad» como en sanidad-ccaa (4/12/2026): cabecera con frase resumen (infracciones y condenados por 1.000,
     con posición y España), «Comparar con» y mapa para elegir; por tema, una fila por indicador con su cifra (tasa o %;
     si solo hay recuentos, el número sin puesto), posición entre las comparables, tira de las 17 (España = raya;
     punto hueco si la cobertura es incompleta) y evolución que se corta en las rupturas no comparables.
     `resumen.json` guarda la fila [número, tasa, %] del total de cada indicador.
