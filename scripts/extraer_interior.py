"""Interior (Portal Estadístico de Criminalidad) -> src/data/observaciones/interior.json.

Conserva las dimensiones originales de cada tabla (sin cubo único) y comprueba:
- suma de territorios = total nacional; suma de los 12 grupos de tipología = total;
- extranjeros por tipología (03005) = extranjeros por país (03007);
- menores: española + extranjera = total (03003).
Si algo no cuadra, se detiene: no se publica nada que no cuadre.
"""
from __future__ import annotations

import json
import re

from comun import DATOS, leer_px, numero, territorio, ultimo_original

PORTAL = "https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/Tabla.htm?path=/{carpeta}/l0/&file={tabla}.px&L=0"
TABLAS = {
    "hechos_conocidos": ("01001", "Datos1", "Hechos conocidos"),
    "hechos_esclarecidos": ("02001", "Datos2", "Hechos esclarecidos"),
    "detenciones": ("03001", "Datos3", "Detenciones e investigados"),
    "detenciones_extranjeros": ("03005", "Datos3", "Detenciones e investigados de extranjeros"),
    "detenciones_extranjeros_pais": ("03007", "Datos3", "Detenciones e investigados de extranjeros"),
    "detenciones_menores": ("03003", "Datos3", "Detenciones e investigados de 14 a 17 años"),
    "ciber_hechos_conocidos": ("05001", "Datos5", "Hechos conocidos de cibercriminalidad"),
}
TOTAL_TIP = "TOTAL INFRACCIONES PENALES"


def tipologia(etiqueta: str) -> dict:
    """«5.2.1.-Robos con fuerza en viviendas» -> código 5.2.1, nivel 3; «3. LIBERTAD SEXUAL» -> 3, nivel 1."""
    if etiqueta == TOTAL_TIP:
        return {"codigo": "T", "etiqueta": "Total infracciones penales", "nivel": 0, "padre": None}
    m = re.match(r"^(\d+(?:\.\d+)*)\.?\s*-?\s*(.+)$", etiqueta)
    if not m:
        raise SystemExit(f"Tipología con formato inesperado: {etiqueta!r}")
    cod = m.group(1)
    partes = cod.split(".")
    return {"codigo": cod, "etiqueta": m.group(2).strip(), "nivel": len(partes),
            "padre": ".".join(partes[:-1]) if len(partes) > 1 else "T"}


def main() -> None:
    salida = {"fuente": "Ministerio del Interior. Portal Estadístico de Criminalidad", "estado": "consolidado",
              "datasets": {}, "tipologias": {}}
    cubos = {}
    for clave, (tabla, carpeta, unidad) in TABLAS.items():
        orig = ultimo_original("interior", f"{tabla}.px")
        px = leer_px(orig["ruta"])
        nombres = [d for d, _ in px["dims"]]
        cod_dims, filas, cubo = [], [], {}
        for d in nombres:
            n = d.lower()
            cod_dims.append("territorio" if "comunidad" in n else "tipologia" if "tipolog" in n
                            else "periodo" if n == "periodo" else "sexo" if n == "sexo"
                            else "nacionalidad" if "nacionalidad" in n else "grupo" if "grupo" in n else n)
        for combo, t in px["celdas"].items():
            fila = []
            for dim, val in zip(cod_dims, combo):
                if dim == "territorio":
                    val = territorio(val)
                elif dim == "tipologia":
                    tip = tipologia(val)
                    salida["tipologias"][tip["codigo"]] = tip
                    val = tip["codigo"]
                elif dim == "periodo":
                    val = int(val)
                fila.append(val)
            v = numero(t)
            fila.append(v)
            filas.append(fila)
            cubo[tuple(fila[:-1])] = v
        cubos[clave] = (cod_dims, cubo)
        salida["datasets"][clave] = {
            "tabla": tabla, "titulo": px["titulo"], "unidad": unidad, "url": PORTAL.format(carpeta=carpeta, tabla=tabla),
            "descarga": orig["url"], "fecha_fichero_fuente": px["creacion"], "fecha_captura": orig["fecha_captura"],
            "nota_fuente": px["nota"], "dims": cod_dims, "filas": filas,
        }
        print(f"{clave}: {len(filas):,} celdas, {px['creacion']}")
    comprobar(cubos)
    derivar_no_extranjeros(salida, cubos)
    (DATOS / "observaciones").mkdir(parents=True, exist_ok=True)
    (DATOS / "observaciones" / "interior.json").write_text(
        json.dumps(salida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("OK: src/data/observaciones/interior.json")


def comprobar(cubos: dict) -> None:
    errores = []
    for clave in ("hechos_conocidos", "detenciones"):
        dims, c = cubos[clave]
        anios = {k[dims.index("periodo")] for k in c}
        for a in anios:
            nac = c[("00", "T", a)]
            suma = sum(v for (t, tip, p), v in c.items() if tip == "T" and p == a and t != "00")
            if suma != nac:
                errores.append(f"{clave} {a}: suma territorios {suma} ≠ nacional {nac}")
            grupos = sum(v for (t, tip, p), v in c.items() if t == "00" and p == a and re.fullmatch(r"\d+", tip))
            if grupos != nac:
                errores.append(f"{clave} {a}: suma de los 12 grupos {grupos} ≠ total {nac}")
    _, ext = cubos["detenciones_extranjeros"]
    _, pais = cubos["detenciones_extranjeros_pais"]
    for (t, tip, s, a), v in ext.items():
        if tip == "T" and s == "Ambos sexos" and pais[(t, "TOTAL", s, a)] != v:
            errores.append(f"extranjeros {t} {a}: 03005={v} ≠ 03007={pais[(t, 'TOTAL', s, a)]}")
    dims, men = cubos["detenciones_menores"]
    for k, v in men.items():
        d = dict(zip(dims, k))
        if d["nacionalidad"] == "Total":
            e = men[tuple("Española" if x == "nacionalidad" else d[x] for x in dims)]
            x = men[tuple("Extranjera" if y == "nacionalidad" else d[y] for y in dims)]
            if e + x != v:
                errores.append(f"menores {d}: {e}+{x} ≠ {v}")
    if errores:
        raise SystemExit("No cuadra:\n  " + "\n  ".join(errores[:20]))
    print("Comprobaciones: territorios, grupos de tipología, extranjeros 03005=03007 y menores ES+EX=total: OK")


def derivar_no_extranjeros(salida: dict, cubos: dict) -> None:
    """D2 (aprobada): «No extranjeros» = total (03001) − extranjeros (03005, ambos sexos). Cálculo propio."""
    _, tot = cubos["detenciones"]
    _, ext = cubos["detenciones_extranjeros"]
    filas = []
    for (t, tip, a), v in tot.items():
        e = ext[(t, tip, "Ambos sexos", a)]
        if e > v:
            raise SystemExit(f"Extranjeros > total en {t} {tip} {a}: no se puede restar")
        filas.append([t, tip, a, v - e])
    salida["datasets"]["detenciones_no_extranjeros"] = {
        "tabla": "03001 − 03005", "titulo": "No extranjeros (cálculo propio: total menos extranjeros)",
        "unidad": "Detenciones e investigados", "calculo_propio": True,
        "formula": "Detenciones e investigados (03001) − detenciones e investigados extranjeros (03005, ambos sexos)",
        "dims": ["territorio", "tipologia", "periodo"], "filas": filas,
    }


if __name__ == "__main__":
    main()
