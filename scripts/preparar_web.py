"""src/data/observaciones/*.json -> public/datos/ (índice + un fichero por indicador, cargado a demanda por la web).

No calcula nada nuevo salvo tasas y porcentajes, siempre sin redondear y con su denominador declarado.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict

from comun import DATOS, RAIZ, TERRITORIOS, ultimo_original

MESES_EN = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}


def actualizacion_ine() -> dict[str, str]:
    """Tabla INE -> fecha (AAAAMMDD) de su última actualización según la API (campo Ultima_Modificacion,
    p. ej. «Tue Jul 14 11:00:00 CEST 2026»)."""
    fechas = {}
    for op in ("CONA", "CONM"):
        for t in json.loads(ultimo_original("ine", f"tablas_{op}.json")["ruta"].read_text(encoding="utf-8")):
            m = re.match(r"\w{3} (\w{3}) (\d{1,2}) .* (\d{4})$", t.get("Ultima_Modificacion", ""))
            if m:
                fechas[str(t["Id"])] = f"{m.group(3)}{MESES_EN[m.group(1)]:02d}{int(m.group(2)):02d}"
    return fechas
from fichas import ficha

SALIDA = RAIZ / "public" / "datos"
INTERIOR_TASA = "por 1.000 habitantes · población residente a 1 de enero (INE), criterio del Balance de Interior · cálculo propio · desde 2012 (serie de población del INE usada)"
INE_TASA = "por 1.000 habitantes de la edad · población residente a 1 de julio (INE), criterio del INE"
NAC = [{"cod": "Total", "etiqueta": "Total", "nivel": 0}, {"cod": "Española", "etiqueta": "Española", "nivel": 1},
       {"cod": "Extranjera", "etiqueta": "Extranjera", "nivel": 1}]

AVISOS_COMUNES = {
    "interior_hechos": [
        "Son infracciones penales conocidas por la policía (denuncias y actuaciones), no todos los delitos que ocurren: muchos no se denuncian.",
        "El lugar es donde se registra el hecho. Incluye a víctimas y autores no residentes (turismo, población de paso).",
        "No informan todas las policías locales; la cobertura de las policías autonómicas cambió con los años (ver rupturas).",
    ],
    "interior_detenciones": [
        "Cuenta detenciones e investigaciones (actuaciones policiales), no personas distintas: una persona puede figurar varias veces.",
        "Una detención o investigación no es una condena: rige la presunción de inocencia.",
        "Incluye a personas no residentes. Por eso no se calculan tasas por población residente (decisión D3).",
    ],
    "ine": [
        "Se toma el año de inscripción de la sentencia firme. Los hechos pueden corresponder a años anteriores.",
        "El territorio es el del órgano judicial que condena, no la residencia de la persona ni el lugar del delito.",
        "No es comparable con los datos policiales de Interior: son otro universo, otra unidad y otro año de referencia.",
    ],
}


def AVISOS_BALANCE(b: dict) -> list[str]:
    # Se cita la nota de la fuente solo si la contiene literalmente (si cambia, no se inventa la cita).
    m = re.search(r"Datos de \d{4} pendientes de consolidar", b["nota_fuente"])
    return [
        ("Datos provisionales" + (f": la fuente indica «{m.group(0)}»." if m else ".")
         + " Pueden cambiar al publicarse los datos anuales consolidados del Portal."),
        f"Acumulado de {b['meses']}, no un año completo: no se compara con los datos anuales ni se extrapola al año.",
        "Clasificación propia del Balance (13 categorías, convencional frente a ciber): no coincide con las 44 tipologías del Portal y no se suman entre sí.",
        "Ejemplo de la diferencia entre provisional y consolidado: el Balance del 4.º trimestre de 2025 dio 2.474.156 infracciones; los datos consolidados del Portal, 2.472.325 (−1.831; −0,07 %).",
        "Son infracciones penales conocidas por la policía, no todos los delitos que ocurren, y se cuentan donde se registran (incluye población de paso).",
        "Sin tasas por población: no se calculan para un acumulado parcial del año.",
        "Variación: la calcula la fuente sobre el mismo periodo del año anterior. Con base cero la fuente publica 100,0 %; aquí se indica «no calculable».",
    ]


def carga(nombre: str) -> dict:
    return json.loads((DATOS / "observaciones" / nombre).read_text(encoding="utf-8"))


def poner(series, dim, ter, anio, v, tasa=None, pct=None):
    series[dim][ter][str(anio)] = [v, tasa, pct]


def main() -> None:
    it = carga("interior.json")
    ine = carga("ine.json")
    ds = it["datasets"]
    pob_enero = {(t, a): p for t, a, p in ine["poblacion_1_enero"]["filas"]}
    tip = [{"cod": c, "etiqueta": v["etiqueta"], "nivel": v["nivel"]} for c, v in it["tipologias"].items()]
    orden = lambda c: [0] if c == "T" else [int(x) + 1 for x in c.split(".")]
    tip.sort(key=lambda x: orden(x["cod"]))
    indicadores = []
    resumen = {}

    def guardar(meta: dict, series: dict) -> None:
        anios = sorted({int(a) for d in series.values() for t in d.values() for a in t})
        meta["periodos"] = [anios[0], anios[-1]]
        meta["ficha"] = ficha(meta["id"])
        total = series[meta["dimension"]["defecto"]]
        resumen[meta["id"]] = {ter: {a: fila for a, fila in filas.items()}  # [número, tasa, %]
                               for ter, filas in total.items() if ter in TERRITORIOS and ter.isdigit()}
        (SALIDA / f"{meta['id']}.json").write_text(json.dumps(series, ensure_ascii=False, separators=(",", ":")),
                                                  encoding="utf-8")
        indicadores.append(meta)

    def interior(clave, id_, nombre, tema, avisos, tasa=False, extra=None, filtro=None):
        d = ds[clave]
        series = defaultdict(lambda: defaultdict(dict))
        i = {k: n for n, k in enumerate(d["dims"])}
        dim = "tipologia" if "tipologia" in i else "nacionalidad" if "nacionalidad" in i else "grupo"
        valores = []
        for f in d["filas"]:
            if "sexo" in i and f[i["sexo"]] != "Ambos sexos":
                continue
            if filtro and any(f[i[k]] != v for k, v in filtro.items()):
                continue
            ter, cod, anio, v = f[i["territorio"]], f[i[dim]], f[i["periodo"]], f[-1]
            p = pob_enero.get((ter, anio)) if tasa else None
            poner(series, cod, ter, anio, v, v / p * 1000 if p else None)
            if cod not in valores:
                valores.append(cod)
        if dim == "tipologia":
            dimension = {"nombre": "Tipología penal", "valores": tip, "defecto": "T"}
        else:
            vals = [{"cod": v, "etiqueta": v.split("-", 1)[-1] if v[0].isdigit() else v.capitalize(),
                     "nivel": 0 if v.upper().startswith("TOTAL") else (2 if v[:4].count(".") >= 2 else 1)} for v in valores]
            vals.sort(key=lambda x: x["nivel"] != 0)
            dimension = {"nombre": "Nacionalidad" if dim == "nacionalidad" else "Grupo penal", "valores": vals,
                         "defecto": vals[0]["cod"]}
        meta = {"id": id_, "nombre": nombre, "tema": tema, "universo": "Interior", "unidad": d["unidad"],
                "tabla": d["tabla"], "tablas_rupturas": [d["tabla"].split()[0]], "fuente": it["fuente"],
                "url": d.get("url"), "estado": "consolidado", "fecha_fuente": d.get("fecha_fichero_fuente"),
                "fecha_captura": d.get("fecha_captura"), "nota_fuente": d.get("nota_fuente", ""),
                "calculo_propio": d.get("calculo_propio", False), "formula": d.get("formula"),
                "dimension": dimension, "tasa": INTERIOR_TASA if tasa else None, "avisos": avisos, **(extra or {})}
        return meta, series

    m, s = interior("hechos_conocidos", "hechos", "Infracciones penales registradas", "Delitos registrados",
                    AVISOS_COMUNES["interior_hechos"], tasa=True)
    guardar(m, s)
    m, s = interior("ciber_hechos_conocidos", "ciber", "Cibercriminalidad registrada", "Delitos registrados",
                    AVISOS_COMUNES["interior_hechos"] + ["Clasificación propia de cibercriminalidad del Portal; no se suma con las tipologías generales."], tasa=True)
    guardar(m, s)
    m, s = interior("hechos_esclarecidos", "esclarecidos", "Hechos esclarecidos", "Delitos registrados",
                    AVISOS_COMUNES["interior_hechos"] + ["No incluye la Ertzaintza: la cifra del País Vasco no es comparable con las demás."])
    guardar(m, s)

    # Detenciones: total, extranjeros (+ % del total) y no extranjeros (D2)
    m, tot = interior("detenciones", "detenciones", "Detenciones e investigados", "Detenciones e investigados",
                      AVISOS_COMUNES["interior_detenciones"])
    guardar(m, tot)
    for clave, id_, nombre, extra in (
        ("detenciones_extranjeros", "det_extranjeros", "Detenciones e investigados de nacionalidad extranjera", []),
        ("detenciones_no_extranjeros", "det_no_extranjeros", "No extranjeros (cálculo propio: total menos extranjeros)",
         ["Se resta el recuento de extranjeros al total de actuaciones del mismo ámbito. El resultado se publica como «no extranjeros» y no permite identificar la nacionalidad de cada caso."]),
    ):
        m, s = interior(clave, id_, nombre, "Detenciones e investigados", AVISOS_COMUNES["interior_detenciones"] + extra,
                        extra={"pct": "% del total de detenciones e investigados del mismo territorio, año y tipología"})
        m["tablas_rupturas"] = ["03001", "03005"]
        if not m.get("url"):  # dato calculado: enlace a las tablas oficiales de las que sale
            m["url"] = ds["detenciones"]["url"]
            m["url_2"] = ds["detenciones_extranjeros"]["url"]
            m["fecha_captura"] = ds["detenciones"]["fecha_captura"]
            m["fecha_fuente"] = ds["detenciones"]["fecha_fichero_fuente"]
        for cod, ters in s.items():
            for ter, anios in ters.items():
                for a, val in anios.items():
                    t = tot[cod][ter][a][0]
                    val[2] = val[0] / t * 100 if t else None
        guardar(m, s)
    m, s = interior("detenciones_extranjeros_pais", "det_pais", "Detenciones e investigados de extranjeros por país",
                    "Detenciones e investigados", AVISOS_COMUNES["interior_detenciones"] + [
                        "La fuente no cruza país con tipo de delito: no existe el dato «país × delito» (ver Cómo leer los datos).",
                        "Recuentos, sin tasas ni puestos: no hay un denominador compatible (incluye no residentes)."],
                    extra={"sin_ranking": True})
    guardar(m, s)

    # Menores de 14 a 17 años (03003): total y por nacionalidad. Interior publica aquí la nacionalidad española
    # (española + extranjera = total, comprobado en extraer_interior.py): no es un cálculo propio.
    avisos_men = AVISOS_COMUNES["interior_detenciones"] + [
        "Subconjunto de las detenciones e investigados de todas las edades (14 a 17 años): no se suma con ellas.",
        "La nota de la tabla indica que no incluye datos de los Mossos d'Esquadra hasta 2019: ver los cambios de serie.",
    ]
    m, men = interior("detenciones_menores", "det_menores", "Detenciones e investigados de 14 a 17 años",
                      "Detenciones e investigados", avisos_men, filtro={"nacionalidad": "Total"})
    guardar(m, men)
    for nac, id_, nombre in (("Extranjera", "det_menores_ext", "Detenciones e investigados de 14 a 17 años de nacionalidad extranjera"),
                             ("Española", "det_menores_esp", "Detenciones e investigados de 14 a 17 años de nacionalidad española")):
        m, s = interior("detenciones_menores", id_, nombre, "Detenciones e investigados", avisos_men,
                        filtro={"nacionalidad": nac},
                        extra={"pct": "% del total de detenciones e investigados de 14 a 17 años del mismo territorio, año y tipología"})
        for cod, ters in s.items():
            for ter, anios in ters.items():
                for a, val in anios.items():
                    t = men[cod][ter][a][0]
                    val[2] = val[0] / t * 100 if t else None
        guardar(m, s)

    # INE
    tasas = defaultdict(dict)
    for dset, ter, sexo, nac, a, v, p, r in ine["tasas"]["filas"]:
        if sexo == "Total":
            tasas[dset][(ter, nac, a)] = r
    for clave, id_, nombre, nac_vals in (
        ("condenados_adultos", "condenados", "Personas condenadas adultas", NAC),
        ("condenados_menores", "condenados_menores", "Personas condenadas de 14 a 17 años", NAC),
        ("delitos_condenados_adultos", "delitos_condenados", "Delitos de las personas condenadas adultas", None),
    ):
        d = ine["datasets"][clave]
        i = {k: n for n, k in enumerate(d["dims"])}
        series = defaultdict(lambda: defaultdict(dict))
        totales = {}
        vals = []
        for f in d["filas"]:
            if "sexo" in i and f[i["sexo"]] != "Total":
                continue
            ter, nac, a, v = f[i["territorio"]], f[i["nacionalidad"]], f[i["periodo"]], f[-1]
            if nac == "Total":
                totales[(ter, a)] = v
            if nac not in vals:
                vals.append(nac)
        for f in d["filas"]:
            if "sexo" in i and f[i["sexo"]] != "Total":
                continue
            ter, nac, a, v = f[i["territorio"]], f[i["nacionalidad"]], f[i["periodo"]], f[-1]
            t = totales.get((ter, a))
            poner(series, nac, ter, a, v, tasas[clave].get((ter, nac, a)), v / t * 100 if t else None)
        valores = nac_vals or [{"cod": v, "etiqueta": v, "nivel": 0 if v == "Total" else 1} for v in vals]
        guardar({"id": id_, "nombre": nombre, "tema": "Condenas", "universo": "INE", "unidad": d["unidad"],
                 "tabla": d["tabla"], "tablas_rupturas": [d["tabla"]], "fuente": ine["fuente"], "url": d["url"],
                 "estado": "definitivo", "fecha_captura": d["fecha_captura"], "lugar": d["lugar"],
                 "fecha_fuente": actualizacion_ine().get(str(d["tabla"])),
                 "dimension": {"nombre": "Nacionalidad", "valores": valores, "defecto": "Total"},
                 "tasa": INE_TASA, "pct": "% del total de su territorio y año",
                 "avisos": AVISOS_COMUNES["ine"] + ([
                     "Las tasas por nacionalidad solo se dan para España: no hay población por comunidad, edad simple y nacionalidad (decisión D4)."]
                     if nac_vals else [])}, series)

    # Balance trimestral (D1): bloque aparte, provisional, con su propia clasificación. No entra en «indicadores»
    # (no se mezcla con los datos anuales en el mismo selector ni en el mismo gráfico).
    bal = carga("balance.json")
    ult = {k: v for k, v in bal["ultimo"].items() if k != "dims"}
    ult.update({"fuente": bal["fuente"], "estado": bal["estado"], "avisos": AVISOS_BALANCE(ult)})
    (SALIDA / "balance.json").write_text(json.dumps(ult, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    balance_indice = {k: ult[k] for k in ("trimestre", "etiqueta", "meses", "anio", "fecha_captura", "fecha_fichero_fuente")}

    # D5: tasa ajustada por edad y sexo (solo España), cargada a demanda por el panel de condenas.
    aj = dict(ine["ajuste_edad_sexo"])
    aj["fuente"] = ine["fuente"]
    (SALIDA / "ajuste_edad_sexo.json").write_text(json.dumps(aj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    territorios = [{"cod": c, "nombre": n} for c, (n, _) in TERRITORIOS.items()]
    mapa_ids = {t["ine"]: t["id"] for t in json.loads((DATOS / "territorios.json").read_text(encoding="utf-8"))}
    for t in territorios:
        t["mapa"] = mapa_ids.get(t["cod"])
    indice = {"actualizado": max(i.get("fecha_captura") or "" for i in indicadores), "territorios": territorios,
              "indicadores": indicadores, "balance": balance_indice, "rupturas": json.loads((DATOS / "rupturas.json").read_text(encoding="utf-8"))}
    (SALIDA / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (SALIDA / "resumen.json").write_text(json.dumps(resumen, separators=(",", ":")), encoding="utf-8")
    print(f"OK: {len(indicadores)} indicadores en public/datos/")


if __name__ == "__main__":
    SALIDA.mkdir(parents=True, exist_ok=True)
    main()
