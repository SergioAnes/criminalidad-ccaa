# Observatorio de criminalidad — Fase 0: auditoría de datos y propuesta

*Fecha: 3 de diciembre de 2026. Estado: **aprobada por el propietario el 3/12/2026**: todas las recomendaciones D1-D8. Nombre del repositorio: `criminalidad-ccaa`.*

*Regla añadida por el propietario: todo dato es oficial. Cualquier cambio de serie (cobertura, ley, clasificación) se refleja en una nota junto al dato. Si dos años no son comparables, la web lo dice y no calcula la variación entre ellos.*

Cómo leer este documento:
- **[Comprobado]**: verificado descargando la tabla oficial y recalculando.
- **[No publicado]**: la fuente no ofrece ese dato o ese cruce.
- **[Pendiente]**: no se ha podido verificar en esta fase.
- **[Recomendación]**: propuesta mía, no requisito del propietario.

---

## 1. Conclusiones en una página

1. **Sí hay base oficial sólida para la web.** Interior tiene tablas descargables en PC-Axis/CSV/XLSX, de 2010 a 2025, para las 17 CCAA, Ceuta, Melilla y las provincias. El INE tiene API JSON de 2013 a 2025. Todo es descargable por script, salvo la web de prensa de Interior (ver punto 6).
2. **El cruce país concreto × delito × CCAA no existe en ninguna fuente oficial** (ni detenciones, ni condenados adultos, ni menores). Lo que sí existe, siempre por separado:
   - país × CCAA × sexo, sin tipología (Interior, detenciones de extranjeros);
   - extranjeros en conjunto × tipología × CCAA × sexo (Interior);
   - española/extranjera × tipología × CCAA × sexo, solo de 14 a 17 años (Interior, menores). Es el único cubo «completo» con nacionalidad;
   - agrupaciones continentales × tipología, solo para el total nacional (INE, condenados adultos).

   El INE **no publica países concretos** de condenados: solo «Española» y grupos (UE, resto de Europa, África, América, Asia, Oceanía).
3. **Hay rupturas de serie enormes** en detenciones e investigados, y deben marcarse siempre:
   - **País Vasco 2024 → 2025:** de 7.565 a 38.776 (×5). Desde 2025 se incluyen los investigados de la Ertzaintza. Esto explica **31.211 de los 42.984** puntos de subida nacional en 2025 (+7,5 %). Sin el País Vasco, la subida es del +2,1 %.
   - **Cataluña 2019 → 2020, extranjeros:** de 2.850 a 37.171 (×13), por la entrada de los Mossos d'Esquadra.
   - Por eso el porcentaje de extranjeros sobre el total nacional (26,1 % en 2019, 31,6 % en 2020, 39,7 % en 2025) **mezcla cambios de cobertura con cambios reales**.
4. **Las tasas oficiales se pueden reproducir exactamente, pero cada organismo usa un denominador distinto:**
   - **INE:** población a **1 de julio** del año. Coinciden las 5 tasas nacionales de la nota de prensa y **las 20 tasas por comunidad (20 de 20)**. Con la población a 1 de enero solo coinciden 7 de 20.
   - **Interior (Balance):** población a **1 de enero** del año. Reproduce 40,4 (criminalidad convencional) y 10,0 (cibercriminalidad) por 1.000 habitantes. Con la de 1 de julio saldrían 40,2 y 9,9.
5. **2025 tiene dos versiones en Interior:** el Balance del 4.º trimestre (provisional) da 2.474.156 infracciones; el Portal Estadístico (consolidado, ficheros del 29/09/2026) da **2.472.325**. 2024 coincide exactamente en ambos (2.454.206). Además, **las clasificaciones no son iguales**: el Balance usa 13 categorías «convencional / ciber»; el Portal, 44 tipologías jerárquicas.
6. **interior.gob.es (prensa) bloquea las descargas por script** con un desafío de Cloudflare. En cambio, el servidor de tablas (`estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/…`) y los PDF de los Balances alojados en ese mismo dominio **sí responden**. La portada del Portal devuelve una página de «Error 403» con código 200: el vigilante debe tratarla como fallo, no como dato.
7. **Interior no marca los datos ausentes.** No hay celdas «..», ni secreto estadístico, ni «no disponible»: un hueco de cobertura (por ejemplo, la Ertzaintza antes de 2025) aparece como una cifra baja, no como ausencia. Por eso **cada nota de cobertura debe pasar a un registro de rupturas** y no fiarse solo de los números.
8. **Errata detectada en la fuente.** La nota de la tabla de detenciones por edad (03009) dice que los investigados de la Ertzaintza se incluyen «a partir de 2024». Sus propios datos lo contradicen (País Vasco: 7.556 en 2024 y 38.768 en 2025) y las demás tablas dicen «a partir de 2025». Hay que tratarlo como una «Nota sobre los datos», al estilo de sanidad-ccaa.

---

## 2. Inventario de fuentes (comprobado)

### 2.1 Ministerio del Interior — Portal Estadístico de Criminalidad (servidor PC-Axis)

Para descargar cada tabla: `https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/files/_px/es/{px|csv_bdsc|xlsx}/DatosN/l0/NNNNN.px?nocab=1`.

Las tablas impares van **por CCAA** y las pares **por provincia**.

Sobre la tabla:
- **Unidad:** la que da la tabla.
- **Años:** todas las tablas de las carpetas Datos1 a Datos5 van de **2010 a 2025**, salvo la de cibercriminalidad (05xxx), que va de **2011 a 2025**.
- **Licencia:** [Pendiente] de confirmar en el aviso legal.

| Tabla | Contenido | Dimensiones reales (n.º de valores) | Unidad |
|---|---|---|---|
| 01001 / 01002 | Hechos conocidos | CCAA (22: + «En el extranjero» y «Desconocida») × tipología (44) × año | Hechos conocidos |
| 02001 / 02002 | Hechos esclarecidos | ídem | Hechos esclarecidos |
| 03001 / 03002 | Detenciones e investigados | CCAA (20) × tipología (44) × año | Detenciones e investigados (actuaciones, no personas) |
| 03003 / 03004 | Ídem, **menores** | CCAA × tipología × sexo (3) × **nacionalidad: Española / Extranjera / Total** × año | ídem |
| 03005 / 03006 | Ídem, **extranjeros** | CCAA × tipología × sexo × año | ídem |
| 03007 / 03008 | Ídem, extranjeros por **país** | CCAA × nacionalidad (52: 36 países, 6 grupos continentales, «Resto…», «Otros», Total) × sexo × año. **Sin tipología** | ídem |
| 03009 / 03010 | Ídem, por **edad** | CCAA × tipología × edad (14-17, 18-30, 31-40, 41-64, más de 64) × sexo × año. **Sin nacionalidad.** Cobertura menor (ver 3.3) | ídem |
| 04001 / 04002 | Victimizaciones | CCAA (22) × tipología × edad (8, incluida «desconocida») × sexo (4, incluido «se desconoce») × año | Victimizaciones (no víctimas únicas) |
| 04003, 04005, 04007 | Ámbito familiar; violencia de género grave; mujeres asesinadas por violencia de género (2008-2025) | CCAA × año | — |
| 05001-05022 | Cibercriminalidad: hechos, esclarecidos, detenciones y victimizaciones | 05013: **país (168) × edad × sexo × CCAA**, sin tipología | — |
| 06001-06020 | Delitos de odio | 06019: país (94) × ámbito (13) × sexo × CCAA, **solo 2025** | — |
| 10001-10010 | Infracciones administrativas (Ley de Seguridad Ciudadana) | CCAA × artículo × mes, 2016-2025 | Sanciones y cuantía |
| 11001-11008 | Allanamiento / usurpación | CCAA × año | — |

**Balance trimestral de criminalidad** (PDF, por ejemplo [4.º trimestre de 2025](https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/dam/jcr:7d3776cd-9ca4-4c02-8ca4-96b2571dbee4/Balance%20de%20Criminalidad%20Cuarto%20Trimestre%202025.pdf)):
- acumulado de enero al trimestre;
- **provisional**;
- 13 categorías propias;
- nacional, CCAA, provincias, islas y 429 municipios de más de 20.000 habitantes.

Ya está publicado el del 1.er trimestre de 2026. ~~[Pendiente]~~ **[Comprobado, 3/12/2026]:** el formato abierto existe. La [página de Balances](https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/balances.html) enlaza cada trimestre (`/DatosBalanceAnt/AAAAT/`, 2016-1 a 2026-2) a un índice `sec/dynPx/inebase/index.htm?type=pcaxis&path=/DatosBalanceAnt/AAAAT/&file=pcaxis` con tres PC-Axis (CCAA, provincias, municipios > 20.000 e islas). El último trimestre está en `/DatosBalanceAct/` (2.º trimestre de 2026: `09004.px`, 17/09/2026); los anteriores, en `/DatosBalanceAnt/l0/` con otro nombre (4.º de 2025: `1509010.px`). El PX del 4.º trimestre de 2025 **reproduce el PDF exactamente** (2.474.156; convencional 1.984.908; ciber 489.248; Andalucía 416.669; Cataluña 495.742; Madrid 392.168) y cuadran territorios, grupos y subtotales. **Nota sobre los datos:** con base cero la fuente publica «100,0 %» (0 → 3) o «0,0 %» (0 → 0); la web lo muestra como «no calculable».

### 2.2 INE — Población condenada (API `servicios.ine.es/wstempus`)

- **Operaciones:** adultos, código 213 (CONA, IOE 30466), 69 tablas; menores, código 214 (CONM, IOE 30467), 62 tablas.
- **Años:** 2013-2025 en todas las tablas. Las de delitos sexuales empiezan en 2017.
- **Calidad:** ninguna celda secreta ni nula.
- **Nota de prensa de 2025:** publicada el 14/07/2026.
- **Unidad:** persona condenada con sentencia firme **inscrita** en el año. El delito puede ser de ese año «o de años anteriores».
- **«Lugar de condena»:** el órgano judicial que dicta la sentencia firme, **no** la residencia ni el lugar del delito. Está en la metodología, pág. 6.
- **Años anteriores:** la metodología dice que hay resultados desde 1998. [Pendiente]: comprobar si 1998-2012 es comparable con 2013 y siguientes; las tablas actuales empiezan en 2013.

| Tabla | Cruce | Nacionalidad |
|---|---|---|
| 25704 (CCAA) · 25708 (provincia) | Personas × sexo × nacionalidad | Española / Extranjera |
| 25645 (nacional) | Personas × sexo × **edad (9 tramos)** × nacionalidad | Española + 8 grupos (UE28, UE27_2020, resto de Europa, África, América, Asia, Oceanía) |
| 25699 | Personas × sexo × edad × nacionalidad × **número de delitos** | Española / Extranjera |
| 26014 / 49050 (nacional) | **Delitos × tipo (61) × nacionalidad** | Española + grupos |
| 26021 (CCAA) · 26024 / 76641 (provincia) | Delitos × nacionalidad, sin tipo | Española + grupos |
| 26017 (CCAA) | Delitos × tipo (61) × CCAA, sin nacionalidad | — |
| 49048 / 25997 | Delitos × tipo detallado (109) | — |
| 28716 · 49059 | Delitos sexuales × nacionalidad. **Dos versiones del catálogo:** 49059 todavía trae «Abusos sexuales» (antes de la LO 10/2022) | Española + grupos |
| Menores: 25743 (CCAA), 49077/25721 (edad 14-17), 26032 (CCAA × delitos/faltas), 26029 (52 tipos, nacional) | — | Española / Extranjera (con la edad, también grupos) |

Duplicados aparentes: 26014 y 49050, y 26024 y 76641, tienen la misma estructura y el mismo tamaño. [Pendiente]: confirmar si son la misma tabla en dos rutas del catálogo, para no cargarla dos veces.

### 2.3 INE — Denominadores (Estadística Continua de Población, operación 450)

| Tabla | Cruce | Uso |
|---|---|---|
| **56938** | Nacional × sexo × **edad simple** × nacionalidad (14 grupos) × país de nacimiento | Adultos 18+ y menores 14-17 por nacionalidad. Con ella se reproducen las tasas nacionales del INE |
| **59238** | CCAA × sexo × **edad simple** | Adultos y menores por CCAA. Con ella se reproducen las 20 tasas por CCAA |
| 59587 / 56942 | CCAA × edad **quinquenal** × nacionalidad | **No sirve para 18+** (el tramo 15-19 corta la edad) |
| 59591 / 56947 | Provincia × quinquenal × nacionalidad | Mismo problema |

Fechas trimestrales (1 de enero, 1 de abril, 1 de julio, 1 de octubre). [Pendiente]: buscar una tabla de **CCAA × edad simple × nacionalidad**. Si no existe, la tasa por nacionalidad de adultos por comunidad **no puede calcularse exactamente** (ver la decisión D4).

### 2.4 Fuentes que quedan sin verificar

- **Estadística penitenciaria** (Interior / SGIP; Cataluña por separado). No se ha encontrado una tabla descargable con nacionalidad × CCAA. Hay referencias en el [CGPJ](https://www.poderjudicial.es/cgpj/es/Temas/Estadistica-Judicial/Plan-Nacional-de-Estadistica-Judicial/Instituciones-Penitenciarias/Estadistica-de-la-Poblacion-Reclusa) y en institutos autonómicos (ISTAC, IBESTAT). Queda para la fase 3.
- **Anuarios Estadísticos de Interior** (PDF), para los años anteriores a 2010.
- **Otras fuentes:** CGPJ, Fiscalía, Eurostat (`crim_*`) y BOE (hitos legales).

### 2.4.1 Porcentaje de esclarecimiento: descartado (4/12/2026)

El portal no publica una tasa de esclarecimiento (solo recuentos en 02001 y 02002). El cociente esclarecidos ÷ conocidos
no es un porcentaje: en 559 combinaciones de comunidad, tipología y año los esclarecidos superan a los conocidos (p. ej.,
homicidios dolosos en Cataluña, 2011: 263 frente a 242), así que los esclarecidos de un año no son un subconjunto de los
hechos de ese año. No se calcula ni se muestra. [Comprobado]

### 2.5 Fuentes nuevas auditadas (4/12/2026) — descargadas y leídas, aún no publicadas

Mismo servidor PC-Axis de Interior (`Datos4`, `Datos6`), tablas por CCAA:

| Tabla | Contenido | Años | Cobertura según la nota de la tabla |
|---|---|---|---|
| 04001 | Victimizaciones × 44 tipologías × edad (6 tramos + desconocida) × sexo | 2013–2025 | PN, GC, Foral y locales en toda la serie; **Ertzaintza desde 2019, Mossos desde 2020**; estafas informáticas sin Mossos/Ertzaintza hasta 2014 |
| 04003 | Victimizaciones en el ámbito familiar × sexo | 2015–2025 | Mujeres: todos los cuerpos; hombres: Ertzaintza desde 2019, Mossos desde 2020. Cita un **cambio de metodología sin fecha** [Pendiente: localizar año en la metodología] |
| 04005 | Mujeres víctimas de hechos graves de violencia de género | 2015–2025 | Todos los cuerpos en toda la serie |
| 04007 | Mujeres muertas por violencia de género (VioGén) | 2008–2025 | — |
| 06001–06011 | Delitos de odio: hechos conocidos, esclarecidos y victimizaciones × ámbito (antigitanismo, aporofobia…) × calificación | 2021–2024 | Todos los cuerpos; País Vasco remite a una nota de la metodología [Pendiente: leerla] |
| 07001–08007 | Propiedad industrial e intelectual (objetos intervenidos) | — | Poco interés para la web |

Comprobado en 04001 [Comprobado]: los totales de edad y sexo cuadran con sus partes (0 descuadres) y la suma de CCAA = total
nacional. **Ojo:** la tabla trae «TOTAL» de edad y «Total sexos» como valores: no sumarlos con las partes. La ruptura se ve
en las cifras: Cataluña 5.825 (2019) → 231.117 (2020); País Vasco 1.369 (2018) → 81.020 (2019); España también se ve
afectada. Una victimización ≠ una persona (una víctima puede contar varias veces) ≠ un hecho.

INE, Estadística de Violencia Doméstica y de Género (operación VGD, 95 tablas): las tablas de la API revisadas son
**solo de ámbito nacional** (víctimas con orden de protección o medidas cautelares, denunciados, condenados). [Pendiente]:
comprobar si hay tablas por CCAA fuera de esta operación.

Recomendación (por orden): 1) victimizaciones 04001 por tipología, sexo y edad, recuentos, con las rupturas 2019/2020;
2) violencia de género (04005, 04007), sin ruptura de cobertura; 3) delitos de odio, solo 2021–2024 y con la nota del
País Vasco leída antes; 4) penitenciaria y Eurostat siguen sin una tabla por CCAA descargable.

---

## 3. Matriz de disponibilidad real

Leyenda: ✅ publicado y comprobado · 🟡 parcial · ❌ no publicado · ⏳ pendiente.

### 3.1 Por universo

| Cruce solicitado | Hechos conocidos (Interior) | Detenciones e investigados, todas las edades (Interior) | Detenciones e investigados, 14-17 (Interior) | Condenados adultos (INE) | Condenados menores (INE) |
|---|---|---|---|---|---|
| Año × CCAA × tipología | ✅ 2010-25 | ✅ | ✅ | 🟡 delitos sí (26017); personas no | ⏳ |
| × provincia | ✅ | ✅ | ✅ | 🟡 sin tipología | 🟡 sin tipología |
| × española / extranjera | ❌ no aplica (un hecho no tiene nacionalidad) | 🟡 extranjeros sí; «españoles» solo restando (D2) | ✅ | ✅ por CCAA | ✅ por CCAA |
| × país concreto | ❌ | 🟡 país × CCAA × sexo, **sin tipología** | ❌ | ❌ solo grupos continentales | ❌ |
| × tipología × nacionalidad | ❌ | 🟡 extranjeros en conjunto × tipología × CCAA | ✅ | 🟡 solo nacional, con grupos | 🟡 solo nacional, ES/EX |
| **País × tipología × CCAA** | ❌ | **❌** | **❌** | **❌** | **❌** |
| × edad × sexo | ❌ | 🟡 sin nacionalidad; cobertura distinta | ✅ (14-17) | ✅ nacional (con nacionalidad); CCAA solo sexo | ✅ nacional |
| Edad × nacionalidad | ❌ | ❌ | 🟡 (solo 14-17) | ✅ nacional | ✅ nacional |
| Trimestral | 🟡 solo el Balance (provisional y con otra clasificación) | ❌ | ❌ | ❌ | ❌ |

### 3.2 Excepciones temáticas con país concreto (no generalizables)
- Cibercriminalidad: detenciones por **país × edad × sexo × CCAA** (05013), sin subtipo de delito.
- Delitos de odio: detenciones por **país × ámbito × sexo × CCAA** (06019), solo 2025.

### 3.3 Coherencia interna de Interior (comprobada)
- **Suma de CCAA = total nacional** en hechos conocidos (con «En el extranjero» y «Desconocida») y en detenciones: diferencia 0 en todos los años probados.
- **Suma de los 12 grupos de tipología = total:** cuadra (2015 y 2025). Hay que guardar el nivel de cada fila para **no sumar padres e hijos**.
- **Total de extranjeros:** la tabla 03005 (por tipología) y la 03007 (por país) dan lo mismo todos los años (245.602 en 2025).
- **Menores:** española + extranjera = total (25.701 en 2025), igual que el tramo 14-17 de la tabla 03009.
- **Tabla por edad (03009) frente a total (03001):** no cuadran.

  | Año | 03009 | 03001 |
  |---|---|---|
  | 2025 | 617.238 | 619.249 |
  | 2019 | 376.732 | 411.903 |

  Hasta 2019 la tabla por edad excluye a los Mossos (Cataluña 2019: 4.469 frente a 38.424). **No se pueden mezclar.**

### 3.4 Pregunta concreta del documento maestro: ¿país × delito × CCAA?

**No, en ninguno de los tres universos.**

Sí se puede responder:
1. Cuántas detenciones o investigaciones de nacionales de un país hay en cada CCAA y año, por sexo, para todos los delitos juntos.
2. Qué tipologías concentran las detenciones de extranjeros en conjunto, por CCAA.
3. Lo mismo para menores, separando españoles y extranjeros.
4. Condenas: los delitos por grupo continental y tipo, solo a nivel nacional.

No se puede (ni se debe) combinar 1 con 2 para estimar «país × delito»: sería reconstruir un cruce a partir de los totales parciales.

---

## 4. Reconciliación con cifras oficiales (muestra)

| Dato | Tabla / cálculo | Publicado | Resultado |
|---|---|---|---|
| Condenados adultos 2025 | 25704: 306.237 (214.875 ES + 91.362 EX) | Nota del INE, 14/07/2026: 306.237; 70,2 % españoles | ✅ exacto |
| Condenados menores 2025 | 25743: 13.245 (10.402 + 2.843) | 13.245 | ✅ |
| Tasa por 1.000 adultos: total / española / extranjera / hombres / mujeres | ÷ población 18+ a **1/7/2025** (56938) = 7,39 / 6,06 / 15,30 / 12,16 / 2,88 | 7,4 / 6,1 / 15,3 / 12,2 / 2,9 | ✅ las 5 |
| Delitos por 1.000 adultos, 19 CCAA + España | 26021 ÷ población 18+ a 1/7/2025 (59238). Madrid 54.204 / 5.969.708 = 9,08; Cataluña 11,17; Andalucía 11,73 | 9,1; 11,2; 11,7 | ✅ **20 de 20** (a 1 de enero: 7 de 20) |
| Interior: infracciones 2025 | Portal 01001: 2.472.325 (consolidado) | Balance 4T: 2.474.156 (provisional) | Diferencia de −1.831 (−0,07 %): provisional frente a consolidado |
| Interior: 2024 | 2.454.206 | 2.454.206 | ✅ |
| Interior 2025 por CCAA, Portal frente a Balance | Andalucía 416.430 / 416.669 · Cataluña 495.978 / 495.742 · Madrid 391.635 / 392.168 | — | Diferencias de unos cientos, en los dos sentidos |
| Tasa de Interior por 1.000 habitantes | 1.984.908 y 489.248 ÷ población total a **1/1/2025** (49.128.297) = 40,40 y 9,96 | 40,4 y 10,0 | ✅ (a 1 de julio no cuadra) |

**Cuidado con la sensibilidad al denominador.** La tasa de extranjeros pasa de 15,99 a 14,86 según se use la población de octubre de 2024 o la de enero de 2026, por el rápido crecimiento de esa población. La fecha del denominador **debe figurar junto a la cifra**.

Muestra descriptiva, solo recuentos y sin tasas (2025, detenciones e investigados de extranjeros, tabla 03007):

| País | Recuento |
|---|---|
| Marruecos | 57.621 |
| Colombia | 25.922 |
| Argelia | 21.812 |
| Rumanía | 21.557 |
| Perú | 12.535 |

Son actuaciones, no personas. Pueden incluir a no residentes. No llevan denominador compatible.

---

## 5. Rupturas y cambios que hay que registrar (comprobado o citado por la fuente)

| Año | Qué cambia | Afecta a |
|---|---|---|
| 2015 | Reforma del Código Penal: desaparecen las faltas y aparecen los delitos leves | Todas las series. En los menores del INE, «Faltas» sigue como categoría |
| 2015 | Estafas informáticas: entran los Mossos y la Ertzaintza | Hechos conocidos 5.5.1 |
| 2016 | Ertzaintza: detenciones por homicidio consumado | Detenciones |
| 2020 | Mossos: robos con violencia o fuerza, homicidios y detenciones de extranjeros | Hechos, esclarecidos, detenciones, tabla 03009 |
| 2020 | Pandemia | Todas |
| 2022-2023 | LO 10/2022 (desaparece el «abuso sexual») y su reforma de 2023 | Catálogo de delitos sexuales: el INE tiene dos versiones de tabla. En Interior, la nota (**) lo agrupa |
| 2025 | Ertzaintza: entran los investigados | Detenciones del País Vasco (×5) y nacionales |
| Siempre | En hechos esclarecidos, la Ertzaintza queda fuera (nota de la tabla 02001) | El % de esclarecimiento del País Vasco no es comparable |

[Recomendación]: un fichero `rupturas.json` (territorio, tabla, tipología, año, texto literal de la fuente, enlace). Los gráficos lo leen. No se calcula ninguna variación que cruce una ruptura sin poner un aviso.

---

## 6. Catálogo de indicadores propuesto

**Prioridad alta (fase 1)**

| Indicador | Fuente | Notas |
|---|---|---|
| Infracciones penales registradas (hechos conocidos), total y por 44 tipologías, CCAA y provincia, 2010-2025 | Portal 01001/01002 | Consolidado. Tasa por 1.000 habitantes a 1 de enero (criterio de Interior) |
| Cibercriminalidad frente a convencional | Portal 05001 + Balance | Mostrar las dos clasificaciones por separado |
| Último trimestre disponible (acumulado) | Balance trimestral | Etiqueta «provisional». Nunca extrapolar a un año completo |
| Detenciones e investigados por tipología y CCAA | 03001 | Con las rupturas marcadas |
| Extranjeros detenidos o investigados: recuento y % del total, por tipología, CCAA y sexo | 03005 / 03007 | Sin tasa (D3) |
| Condenados adultos y menores: total, sexo, nacionalidad y tasas oficiales por 1.000 | INE 25704, 25743 + ECP a 1 de julio | Reproduce al INE (comprobado) |
| Delitos inscritos por CCAA y tasa | INE 26021 | Reproduce al INE (20 de 20) |
| Mapa, ranking, evolución y tabla por indicador | — | Igual que en las otras webs |

**Prioridad media (fase 2)**

| Indicador | Fuente | Notas |
|---|---|---|
| Tasa de condenados ajustada por edad y sexo, española frente a extranjera y grupos continentales (**nacional**) | 25645 + 56938 | Viable: hay cruce conjunto en el numerador y en el denominador. Se muestran la tasa bruta y la ajustada |
| Delitos por tipo × grupo de nacionalidad (nacional) | 26014 | — |
| Número de delitos por condenado | 25699 / 76640 | — |
| Menores: tipología × española/extranjera × CCAA (Interior) y condenas (INE) | 03003, 25743 | — |
| Victimizaciones por tipología, edad y sexo | 04001 | — |
| Violencia de género | 04005 / 04007 | — |
| Hechos esclarecidos y % de esclarecimiento | 02001 | Sin el País Vasco o con aviso |
| Delitos sexuales (dos catálogos INE + Interior) | — | Sin sumar registros superpuestos |

**Prioridad baja (fase 3)**
- Provincias y municipios (Balance).
- Ciber y odio por país.
- Población penitenciaria (⏳).
- Contexto socioeconómico, con avisos de falacia ecológica.
- Datos anteriores a 2010 y anteriores a 2013 (⏳).

---

## 7. Propuesta de web (reutilizando la familia sanidad / educación / presupuestos)

**Patrones que se reutilizan** (inspeccionados en modo lectura en `C:\Proyectos`):
- **La base es educacion-ccaa**, la más madura:
  - Next.js 16 + TypeScript con exportación estática a Vercel;
  - una página con vistas por `#hash` y el estado en la dirección (permalinks);
  - `ui.ts` con DOM imperativo y `plegable()`.
- **Datos:**
  - observaciones en formato largo + ficha por indicador (definición, numerador, denominador, qué no mide, fiabilidad, avisos, rango plausible);
  - la compilación falla si una cifra no tiene ficha, fuente o estado.
- **Scripts:**
  - `descargar.py`, que escribe un `manifest.json` con la URL, la fecha y el sha256 de cada original;
  - un `extraer_<fuente>.py` por fuente, con sus comprobaciones;
  - `comun.py`, que ya trae el lector de PC-Axis (sirve tal cual para Interior);
  - `datos-originales/` fuera de git.
- **Reglas que se mantienen:**
  - Ceuta y Melilla aparte;
  - España = dato oficial, nunca la media de las CCAA;
  - nada de explicar saltos por nuestra cuenta;
  - «Nota sobre los datos» para erratas.
- **Vigilante de fuentes** en GitHub Actions:
  - Interior: `CREATION-DATE` de cada PX y aparición de un nuevo Balance;
  - INE: último periodo por la API;
  - interior.gob.es como `solo_local` (Cloudflare);
  - la portada del Portal (403 con código 200) se trata como fallo.

**Navegación** (cuatro vistas, coherentes con las otras webs):

```
[Datos]  [Nacionalidad y edad]  [Tu comunidad]  [Cómo leer los datos]
 Datos → temas: Resumen · Delitos registrados · Tipologías · Detenciones · Condenas · Víctimas
   ┌──────── selector de UNIVERSO (siempre visible, con su definición en una línea) ────────┐
   │ Indicador ▾   Año ▾   Tipología ▾ (solo si la tabla la tiene)   Unidad: nº | por 1.000 │
   └─────────────────────────────────────────────────────────────────────────────────────────┘
   [Mapa CCAA]  [Tarjetas: valor · variación · fuente · periodo · estado]
   [Ranking | Evolución (rupturas marcadas) | Tabla + CSV]
   ▸ Avisos de este dato (plegado, resumen en una línea)
```

- **La matriz de capacidades** (sección 3) decide qué filtros se activan. Si un filtro no es compatible, se desactiva con la explicación (por ejemplo, «País + tipología: la fuente no lo publica»).
- **Modelo de datos:** el del documento maestro (`sources`, `datasets`, `observations`, `population`, `classifications`, `derived_metrics`), sin un cubo único. Cada dataset conserva sus dimensiones originales y sus etiquetas literales.

**Umbrales para recuentos pequeños** [Recomendación, cálculo propio y documentado]:
- aviso si N < 20 o P < 5.000;
- sin tasa si N < 5 o P < 1.000.

Siempre distinto de la supresión oficial, que hoy no existe en estas tablas.

**Esfuerzo relativo:**

| Fase | Esfuerzo | Qué incluye |
|---|---|---|
| Fase 1 | Alto | Unas 6 tablas de Interior + 4 del INE + población + el armazón de la web y el vigilante |
| Fase 2 | Medio | — |
| Fase 3 | Medio-alto | Por las fuentes sin verificar |

---

## 8. Decisiones pendientes de tu aprobación (con mi recomendación)

**D1. Dos versiones de 2025 en Interior.**
[Recomendación]: los datos anuales del Portal (consolidados) como dato principal. El Balance trimestral, en un bloque aparte «Último trimestre (provisional)», con su propia clasificación. No se mezclan en un mismo gráfico.

**D2. «Españoles» en detenciones de todas las edades.** Interior no los publica: solo el total y los extranjeros.
[Recomendación]: mostrar «Total − extranjeros» con la etiqueta **«No extranjeros (cálculo propio: total menos extranjeros)»**. No hay categoría de nacionalidad desconocida que lo garantice, aunque en menores sí cuadra ES + EX = total. No es reconstruir un cruce: es la diferencia de dos cifras de la misma familia de tablas y con la misma cobertura.

**D3. Tasas por nacionalidad en detenciones.**
[Recomendación]: **no ofrecerlas**. Se muestran el recuento y el % del total. Motivos:
- la unidad son actuaciones, no personas;
- incluyen a no residentes (turistas, personas en tránsito);
- hay rupturas de cobertura de ×5 y ×13.

Una tasa con población residente sería engañosa (sección 5.1 del documento maestro). Las tasas por nacionalidad se dan **solo con las condenas del INE**, que reproduce el propio INE.

**D4. Tasas por nacionalidad de condenados por CCAA.** El INE no las publica y no se ha encontrado la población por CCAA × edad simple × nacionalidad.
[Recomendación]: tasa española/extranjera solo a nivel nacional. Por CCAA, recuentos y % hasta que aparezca un denominador exacto. Nada de aproximar el tramo 15-19.

**D5. Ajuste por edad y sexo.**
[Recomendación]: estandarización directa solo a nivel nacional (25645 + 56938). Pesos: población española total de 18+ a 1/7/2025, por los 9 tramos de edad del INE × sexo, publicados en la metodología. La tasa bruta y la ajustada siempre juntas.

**D6. Rupturas del País Vasco (2025) y de Cataluña (2020).**
[Recomendación]: marcarlas en el gráfico y no calcular variaciones que las crucen. Como ayuda, la variación de «España sin las CCAA afectadas», etiquetada como cálculo propio. Por ejemplo, 2024 → 2025 sin el País Vasco: +2,1 %.

**D7. Periodo inicial.** Interior desde 2010 e INE desde 2013 (lo que hay en tablas comparables). Los años anteriores, solo si la fase 3 demuestra que son comparables.

**D8. Nombre del proyecto y del repositorio.** Por coherencia con los otros: `seguridad-ccaa` o `criminalidad-ccaa`. Repositorio público en GitHub y Vercel (Hobby), con el mismo flujo de ramas.

---

## 9. Evidencias de esta auditoría

Descargas originales sin modificar y scripts de comprobación (carpeta temporal de la sesión; se perderá al reiniciar):
`C:\Users\Jesus\AppData\Local\Temp\claude\48d119e8f6ed8e5a\93ed140c-cd62-46d7-88e0-dd355285d05c\scratchpad\`
- `raw\px\`: 28 tablas PX de Interior (fechas de creación de los ficheros entre el 28/04 y el 02/12/2026);
- `raw\inedata\`: 20 tablas del INE + población;
- `raw\bal\`: Balance del 4.º trimestre de 2025;
- `raw\met_cona.pdf` / `met_conm.pdf`: metodologías del INE;
- `tools\`: lector PX y scripts de reconciliación (`chk1.py`, `chk2.py`, `chk3.py`, `ine_chk.py`).

Al aprobar la fase 1, se descargarían de nuevo con `descargar.py` (manifest + sha256) dentro del proyecto. Las de esta carpeta no se usan como fuente.
