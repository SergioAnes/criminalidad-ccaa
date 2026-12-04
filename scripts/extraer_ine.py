"""INE (Población condenada adulta y menor) -> src/data/observaciones/ine.json.

Tasas por 1.000 con el denominador del INE: población residente a 1 de julio del año (ECP; 56938 nacional por
nacionalidad y sexo, 59238 por CCAA). El script se detiene si no reproduce las tasas publicadas en la nota de prensa.
"""
from __future__ import annotations

import collections
import datetime as dt
import json
import re

from comun import DATOS, territorio, ultimo_original

API = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{t}"
WEB = "https://www.ine.es/jaxiT3/Tabla.htm?t={t}"
NOTA_2025 = "https://www.ine.es/dyngs/Prensa/EPCAEPCM2025.htm"
# Tasas publicadas en la nota de prensa de 14/07/2026 (año 2025), para comprobar el denominador.
PUBLICADO_2025 = {"adultos_total": 7.4, "adultos_Española": 6.1, "adultos_Extranjera": 15.3,
                  "adultos_Hombres": 12.2, "adultos_Mujeres": 2.9}
PUBLICADO_DELITOS_CCAA_2025 = {"08": 8.9, "13": 9.1, "07": 9.7, "12": 9.7, "11": 9.9, "02": 11.0, "17": 11.0, "00": 11.1,
                               "09": 11.2, "01": 11.7, "14": 11.9, "05": 12.1, "16": 12.1, "03": 12.4, "06": 12.5,
                               "10": 12.7, "15": 13.0, "04": 14.3, "19": 15.1, "18": 21.3}


def cargar(nombre: str) -> tuple[list, dict]:
    o = ultimo_original("ine", nombre)
    return json.loads(o["ruta"].read_text(encoding="utf-8")), o


def fecha(d: dict) -> str:
    # La API da milisegundos UTC de la medianoche española: +2 h basta para caer en el día correcto.
    return dt.datetime.fromtimestamp(d["Fecha"] / 1000 + 7200, dt.UTC).date().isoformat()


def edad(partes: list[str]) -> int | None:
    for p in partes:
        if re.fullmatch(r"\d+ años?", p) or p in ("90 y más años", "100 y más años"):
            return int(p.split()[0])
    return None


def poblacion() -> dict:
    """{(territorio, nacionalidad, sexo, tramo, año): población a 1 de julio}; tramos 18+ y 14-17."""
    pob = collections.defaultdict(float)
    for nat in ("total", "espanola", "extranjera"):
        for sx, sexo in (("t", "Total"), ("h", "Hombres"), ("m", "Mujeres")):
            serie, _ = cargar(f"56938_{nat}_{sx}.json")
            for x in serie:
                a = edad([p.strip() for p in x["Nombre"].split(".")])
                if a is None:
                    continue
                for d in x["Data"]:
                    f = fecha(d)
                    if f.endswith("-07-01"):
                        tramo = "18+" if a >= 18 else "14-17" if 14 <= a <= 17 else None
                        if tramo:
                            n = {"total": "Total", "espanola": "Española", "extranjera": "Extranjera"}[nat]
                            pob[("00", n, sexo, tramo, int(f[:4]))] += d["Valor"]
    serie, _ = cargar("59238.json")
    for x in serie:
        partes = [p.strip() for p in x["Nombre"].split(".")]
        a = edad(partes)
        if a is None:
            continue
        ter = partes[0] if partes[0] != "Total" else next(p for p in partes[1:] if edad([p]) is None)
        cod = territorio(ter)
        if cod == "00":
            continue
        for d in x["Data"]:
            f = fecha(d)
            if f.endswith("-07-01"):
                tramo = "18+" if a >= 18 else "14-17" if 14 <= a <= 17 else None
                if tramo:
                    pob[(cod, "Total", "Total", tramo, int(f[:4]))] += d["Valor"]
    return pob


def poblacion_enero() -> list:
    """Población total (todas las edades) a 1 de enero por territorio y año: denominador de Interior."""
    serie, o = cargar("59238.json")
    filas = []
    for x in serie:
        partes = [p.strip() for p in x["Nombre"].split(".")]
        if "Todas las edades" not in partes:
            continue
        ter = partes[0] if partes[0] != "Total" else next(p for p in partes[1:] if p != "Todas las edades")
        for d in x["Data"]:
            if fecha(d).endswith("-01-01"):
                filas.append([territorio(ter), int(fecha(d)[:4]), d["Valor"]])
    return filas


def series(nombre: str, campos) -> list:
    """Filas [*dims, año, valor] a partir del nombre de cada serie (solo «Dato base»)."""
    datos, o = cargar(nombre)
    filas = []
    for x in datos:
        partes = [p.strip() for p in x["Nombre"].split(".") if p.strip()]
        if "Dato base" not in partes:
            continue
        dims = campos(partes)
        if dims is None:
            continue
        for d in x["Data"]:
            filas.append([*dims, d["Anyo"], d["Valor"]])
    return filas, o


def main() -> None:
    pob = poblacion()
    sal = {"fuente": "INE. Estadística de la Población Condenada (adulta y menor de edad)", "estado": "definitivo",
           "denominador": "Población residente a 1 de julio del año (INE, Estadística Continua de Población). "
                          "Adultos: 18 y más años; menores: 14 a 17 años.", "datasets": {}}

    def ccaa_sexo_nac(p):  # «Total. Madrid, Comunidad de. Dato base. Española.»
        return [territorio(p[1]), p[0], p[3]]
    filas, o = series("25704.json", ccaa_sexo_nac)
    sal["datasets"]["condenados_adultos"] = {"tabla": "25704", "url": WEB.format(t=25704), "descarga": o["url"],
        "fecha_captura": o["fecha_captura"], "unidad": "Personas condenadas (sentencia firme inscrita en el año)",
        "lugar": "Lugar de condena (órgano judicial), no residencia",
        "dims": ["territorio", "sexo", "nacionalidad", "periodo"], "filas": filas}

    def men(p):  # «Total Nacional. Total. Española. Dato base.»
        return [territorio(p[0]), p[1], p[2]]
    filas_m, o = series("25743.json", men)
    sal["datasets"]["condenados_menores"] = {"tabla": "25743", "url": WEB.format(t=25743), "descarga": o["url"],
        "fecha_captura": o["fecha_captura"], "unidad": "Personas condenadas de 14 a 17 años",
        "lugar": "Lugar de condena (órgano judicial), no residencia",
        "dims": ["territorio", "sexo", "nacionalidad", "periodo"], "filas": filas_m}

    def delitos_ccaa(p):  # «Madrid, Comunidad de. Dato base. Delitos. Total.»
        return [territorio(p[0]), p[-1]] if p[2] == "Delitos" else None
    filas_d, o = series("26021.json", delitos_ccaa)
    sal["datasets"]["delitos_condenados_adultos"] = {"tabla": "26021", "url": WEB.format(t=26021), "descarga": o["url"],
        "fecha_captura": o["fecha_captura"], "unidad": "Delitos inscritos de personas condenadas adultas",
        "lugar": "Lugar de condena (órgano judicial), no residencia",
        "dims": ["territorio", "nacionalidad", "periodo"], "filas": filas_d}

    # Tasas por 1.000 (cálculo con el denominador oficial; se comprueba contra lo publicado)
    tasas = []
    for t, sexo, nac, a, v in filas:
        tramo_pob = pob.get((t, nac, sexo, "18+", a)) if t == "00" else (
            pob.get((t, "Total", "Total", "18+", a)) if sexo == "Total" and nac == "Total" else None)
        if tramo_pob:
            tasas.append(["condenados_adultos", t, sexo, nac, a, v, tramo_pob, v / tramo_pob * 1000])
    for t, nac, a, v in filas_d:
        if nac == "Total" and pob.get((t, "Total", "Total", "18+", a)):
            p = pob[(t, "Total", "Total", "18+", a)]
            tasas.append(["delitos_condenados_adultos", t, "Total", nac, a, v, p, v / p * 1000])
    for t, sexo, nac, a, v in filas_m:
        p = pob.get((t, nac, sexo, "14-17", a)) if t == "00" else (
            pob.get((t, "Total", "Total", "14-17", a)) if sexo == "Total" and nac == "Total" else None)
        if p:
            tasas.append(["condenados_menores", t, sexo, nac, a, v, p, v / p * 1000])
    sal["tasas"] = {"por": 1000, "calculo": "valor / población a 1 de julio × 1.000 (sin redondear)",
                    "dims": ["dataset", "territorio", "sexo", "nacionalidad", "periodo", "valor", "poblacion", "tasa"],
                    "filas": tasas}
    comprobar(tasas)
    pe = poblacion_enero()
    p25 = {(t, a): v for t, a, v in pe}[("00", 2025)]
    if round(1984908 / p25 * 1000, 1) != 40.4 or round(489248 / p25 * 1000, 1) != 10.0:
        raise SystemExit("La población a 1 de enero no reproduce las tasas del Balance de Interior (40,4 y 10,0)")
    publicado = {(n_, a_): v for t, sexo, n_, a_, v in filas if t == "00" and sexo == "Total"}
    sal["ajuste_edad_sexo"] = ajuste_edad_sexo(publicado)
    sal["poblacion_1_enero"] = {"tabla": "59238", "url": WEB.format(t=59238), "uso": "Denominador de Interior",
                                "dims": ["territorio", "periodo", "poblacion"], "filas": pe}
    (DATOS / "observaciones" / "ine.json").write_text(json.dumps(sal, ensure_ascii=False, separators=(",", ":")),
                                                     encoding="utf-8")
    print(f"OK: ine.json ({len(filas)} + {len(filas_m)} + {len(filas_d)} filas, {len(tasas)} tasas)")


# --- D5: tasa de condenados adultos ajustada por edad y sexo (solo España) -----------------------------------------------
TRAMOS = [(18, 20, "De 18 a 20 años"), (21, 25, "De 21 a 25 años"), (26, 30, "De 26 a 30 años"),
          (31, 35, "De 31 a 35 años"), (36, 40, "De 36 a 40 años"), (41, 50, "De 41 a 50 años"),
          (51, 60, "De 51 a 60 años"), (61, 70, "De 61 a 70 años"), (71, 200, "71 y más años")]


def tramo(a: int) -> str | None:
    return next((n for lo, hi, n in TRAMOS if lo <= a <= hi), None)


def ajuste_edad_sexo(publicado: dict) -> dict:
    """Estandarización directa (D5). Numerador: 25645 (España, sexo × 9 tramos de edad × nacionalidad). Denominador:
    56938, población a 1 de julio por edad simple, agrupada en los mismos tramos. Población estándar: la población
    residente total de 18 y más años del mismo año, por sexo y tramo. La tabla no trae la fila «Extranjera»: se obtiene
    como total − española en cada celda (los grupos UE27_2020 no suman el total antes de 2020). Comprueba que los
    totales coinciden con 25704 y que la tasa bruta reproduce la publicada por el INE en 2025."""
    datos, o = cargar("25645.json")
    n = collections.defaultdict(float)
    for x in datos:
        p = [q.strip() for q in x["Nombre"].split(".") if q.strip()]
        if "Dato base" not in p or "Total Nacional" not in p:
            continue
        for d in x["Data"]:
            n[(p[0], p[1], p[2], d["Anyo"])] = d["Valor"]
    pob = collections.defaultdict(float)
    for nat, nom in (("total", "Total"), ("espanola", "Española"), ("extranjera", "Extranjera")):
        for sx, sexo in (("h", "Hombres"), ("m", "Mujeres")):
            serie, _ = cargar(f"56938_{nat}_{sx}.json")
            for x in serie:
                a = edad([q.strip() for q in x["Nombre"].split(".")])
                if a is None or tramo(a) is None:
                    continue
                for d in x["Data"]:
                    if fecha(d).endswith("-07-01"):
                        pob[(sexo, nom, tramo(a), int(fecha(d)[:4]))] += d["Valor"]
    celdas = [(s, t) for s in ("Hombres", "Mujeres") for _, _, t in TRAMOS]
    num = lambda s, nac, t, a: n[(s, "Total", t, a)] - n[(s, "Española", t, a)] if nac == "Extranjera" else n[(s, nac, t, a)]
    filas, err, pequenas = [], [], 0
    for a in sorted({k[3] for k in n}):
        if not all(pob[(s, "Total", t, a)] for s, t in celdas):
            continue
        peso = {c: pob[(c[0], "Total", c[1], a)] for c in celdas}
        total_peso = sum(peso.values())
        for nac in ("Total", "Española", "Extranjera"):
            casos = sum(num(s, nac, t, a) for s, t in celdas)
            if casos != publicado[(nac, a)]:
                err.append(f"{a} {nac}: 25645 suma {casos}, 25704 publica {publicado[(nac, a)]}")
            if any(num(s, nac, t, a) < 0 for s, t in celdas):
                err.append(f"{a} {nac}: celda negativa")
            pequenas += sum(1 for s, t in celdas if num(s, nac, t, a) < 5 or pob[(s, nac, t, a)] < 1000)
            p_total = sum(pob[(s, nac, t, a)] for s, t in celdas)
            bruta = casos / p_total * 1000
            ajustada = sum(peso[c] / total_peso * num(c[0], nac, c[1], a) / pob[(c[0], nac, c[1], a)] for c in celdas) * 1000
            filas.append([a, nac, casos, p_total, bruta, ajustada])
    b25 = {nac: br for a, nac, _, _, br, _ in filas if a == 2025}
    for nac, pub in (("Total", 7.4), ("Española", 6.1), ("Extranjera", 15.3)):
        if round(b25[nac], 1) != pub:
            err.append(f"2025 {nac}: tasa bruta {b25[nac]:.3f}, el INE publica {pub}")
    if err:
        raise SystemExit("Ajuste por edad y sexo, no cuadra:\n  " + "\n  ".join(err[:20]))
    print(f"Ajuste por edad y sexo: {len(filas)} tasas; totales = 25704 y bruta 2025 = publicada: OK"
          f" ({pequenas} celdas con menos de 5 casos o 1.000 habitantes)")
    return {"tabla": "25645", "url": WEB.format(t=25645), "descarga": o["url"], "fecha_captura": o["fecha_captura"],
            "tabla_poblacion": "56938", "url_poblacion": WEB.format(t=56938),
            "metodo": "Estandarización directa por sexo y 9 tramos de edad (18 y más años). Población estándar: "
                      "población residente total de 18 y más años del mismo año a 1 de julio (INE).",
            "extranjera": "Total − española en cada celda de sexo y edad (cálculo propio; el total coincide con el "
                          "de extranjeros publicado en la tabla 25704)",
            "celdas_pequenas": pequenas,
            "dims": ["periodo", "nacionalidad", "condenados", "poblacion", "tasa_bruta", "tasa_ajustada"], "filas": filas}


def comprobar(tasas: list) -> None:
    t = {(d, ter, s, n, a): r for d, ter, s, n, a, _, _, r in tasas}
    err = []
    for k, pub in PUBLICADO_2025.items():
        grupo = k.split("_")[1]
        clave = ("condenados_adultos", "00", grupo if grupo in ("Hombres", "Mujeres") else "Total",
                 grupo if grupo in ("Española", "Extranjera") else "Total", 2025)
        if round(t[clave], 1) != pub:
            err.append(f"{k}: calculado {t[clave]:.3f}, publicado {pub}")
    for ter, pub in PUBLICADO_DELITOS_CCAA_2025.items():
        r = t[("delitos_condenados_adultos", ter, "Total", "Total", 2025)]
        if round(r, 1) != pub:
            err.append(f"delitos {ter}: calculado {r:.3f}, publicado {pub}")
    if err:
        raise SystemExit("No se reproducen las tasas publicadas por el INE (" + NOTA_2025 + "):\n  " + "\n  ".join(err))
    print(f"Tasas 2025 reproducidas: 5 nacionales y {len(PUBLICADO_DELITOS_CCAA_2025)} de delitos por CCAA: OK")


if __name__ == "__main__":
    main()
