"""Interior, Balance trimestral de criminalidad (provisional, D1) -> src/data/observaciones/balance.json.

Usa el último trimestre descargado (bloque aparte en la web) y el cierre de 2025, que se guarda solo para comprobar
que el PC-Axis reproduce el PDF publicado (tests). Comprueba y se detiene si algo no cuadra:
- suma de territorios = total nacional; grupos 1-11 = criminalidad convencional; 12 + 13 = cibercriminalidad;
  convencional + ciber = total; 5.1 + 5.2 = 5; 7.1 <= 7;
- la variación que publica la fuente coincide con la recalculada (con base distinta de cero).
Con base cero la fuente publica 100,0 % (o 0,0 %): la web no lo reproduce (no es calculable) y lo anota.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from comun import DATOS, ORIGINALES, leer_px, normaliza, numero, territorio, ultimo_original

VISOR = "https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/Tabla.htm?path=/{carpeta}/l0/&file={fichero}.px&L=0"
PAGINA = "https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/balances.html"
ORDINAL = {"1": "1.er", "2": "2.º", "3": "3.er", "4": "4.º"}


def categoria(etiqueta: str) -> dict:
    """Clasificación propia del Balance (13 categorías + subtotales). No equivale a las tipologías del Portal."""
    e = " ".join(etiqueta.split())
    fijas = {"I. CRIMINALIDAD CONVENCIONAL": ("conv", "Criminalidad convencional", 1, "T"),
             "II. CIBERCRIMINALIDAD (infracciones penales cometidas en/por medio ciber)":
                 ("ciber", "Cibercriminalidad (infracciones cometidas en o por medios cibernéticos)", 1, "T"),
             "III. TOTAL INFRACCIONES PENALES": ("T", "Total infracciones penales", 0, None)}
    if e in fijas:
        cod, et, niv, padre = fijas[e]
        return {"codigo": cod, "etiqueta": et, "nivel": niv, "padre": padre}
    m = re.match(r"^(\d+)(?:\.(\d+))?\.?-?\s*(.+)$", e)
    if not m:
        raise SystemExit(f"Categoría del Balance con formato inesperado: {etiqueta!r}")
    g, sub, texto = m.groups()
    if sub:
        return {"codigo": f"{g}.{sub}", "etiqueta": texto.strip(), "nivel": 3, "padre": g}
    return {"codigo": g, "etiqueta": texto.strip(), "nivel": 2, "padre": "ciber" if int(g) >= 12 else "conv"}


def ultimo_balance() -> str:
    manifest = json.loads((ORIGINALES / "manifest.json").read_text(encoding="utf-8"))
    trimestres = {m.group(1) for x in manifest if x["fuente"] == "balance"
                  for m in [re.fullmatch(r"balance_(\d{5})_ccaa\.px", Path(x["fichero"]).name)] if m}
    if not trimestres:
        raise SystemExit("Falta el Balance: ejecuta python scripts/descargar.py balance")
    return max(trimestres)


def extraer(trimestre: str) -> dict:
    orig = ultimo_original("balance", f"balance_{trimestre}_ccaa.px")
    px = leer_px(orig["ruta"])
    (_, ters), (_, cats), (_, pers) = px["dims"]
    if len(pers) != 3 or not normaliza(pers[2]).startswith("variacion"):
        raise SystemExit(f"Balance {trimestre}: periodos inesperados {pers}")
    m_ant, m_act = (re.fullmatch(r"(\S+) (\d{4})", p.strip()) for p in pers[:2])
    if not (m_ant and m_act) or m_ant.group(1) != m_act.group(1):
        raise SystemExit(f"Balance {trimestre}: periodos inesperados {pers}")
    meses, anio_ant, anio_act = m_act.group(1), int(m_ant.group(2)), int(m_act.group(2))
    if str(anio_act) != trimestre[:4]:
        raise SystemExit(f"Balance {trimestre}: el fichero es de {anio_act}")
    categorias = {}
    filas, cubo, errores, base_cero = [], {}, [], []
    for t in ters:
        ter = territorio(t)
        for c in cats:
            cat = categoria(c)
            categorias[cat["codigo"]] = cat
            a, b, var = (numero(px["celdas"][(t, c, p)]) for p in pers)
            cubo[(ter, cat["codigo"])] = (a, b)
            if a == 0:
                var_web = None
                if var != 0 or b != 0:
                    base_cero.append([ter, cat["codigo"], b, var])
            else:
                var_web = (b / a - 1) * 100
                if abs(var_web - var) > 0.05 + 1e-9:  # la fuente redondea a 1 decimal (−31,25 → −31,3)
                    errores.append(f"{ter} {cat['codigo']}: variación de la fuente {var} ≠ recalculada {var_web:.2f}")
            filas.append([ter, cat["codigo"], a, b, var])
    for i, per in enumerate((anio_ant, anio_act)):
        for cod in categorias:
            nac = cubo[("00", cod)][i]
            suma = sum(v[i] for (t, c), v in cubo.items() if c == cod and t != "00")
            if suma != nac:
                errores.append(f"{per} {cod}: suma de territorios {suma} ≠ nacional {nac}")
        for ter in {t for t, _ in cubo}:
            v = lambda c: cubo[(ter, c)][i]
            if sum(v(str(g)) for g in range(1, 12)) != v("conv"):
                errores.append(f"{per} {ter}: grupos 1-11 ≠ convencional")
            if v("12") + v("13") != v("ciber"):
                errores.append(f"{per} {ter}: 12 + 13 ≠ cibercriminalidad")
            if v("conv") + v("ciber") != v("T"):
                errores.append(f"{per} {ter}: convencional + ciber ≠ total")
            if v("5.1") + v("5.2") != v("5"):
                errores.append(f"{per} {ter}: 5.1 + 5.2 ≠ 5")
            if v("7.1") > v("7"):
                errores.append(f"{per} {ter}: 7.1 > 7")
    if errores:
        raise SystemExit(f"Balance {trimestre}, no cuadra:\n  " + "\n  ".join(errores[:20]))
    carpeta, fichero = re.search(r"/px/(\w+)/l0/(\w+)\.px", orig["url"]).groups()
    print(f"Balance {trimestre} ({meses} {anio_ant}/{anio_act}): {len(filas)} filas; comprobaciones OK;"
          f" {len(base_cero)} variaciones con base cero no reproducidas")
    return {
        "trimestre": trimestre, "etiqueta": f"{ORDINAL[trimestre[4]]} trimestre de {anio_act}",
        "meses": meses, "anio_anterior": anio_ant, "anio": anio_act,
        "periodos": [pers[0].strip(), pers[1].strip()], "titulo": px["titulo"], "tabla": fichero,
        "url": VISOR.format(carpeta=carpeta, fichero=fichero), "pagina": PAGINA, "descarga": orig["url"],
        "fecha_fichero_fuente": px["creacion"], "fecha_captura": orig["fecha_captura"], "nota_fuente": px["nota"],
        "unidad": "Infracciones penales conocidas (hechos conocidos), acumulado del año",
        "categorias": sorted(categorias.values(), key=lambda c: list(categorias).index(c["codigo"])),
        "dims": ["territorio", "categoria", "valor_anterior", "valor", "variacion_fuente"], "filas": filas,
        "base_cero": base_cero,
    }


def main() -> None:
    ultimo = ultimo_balance()
    salida = {"fuente": "Ministerio del Interior. Balance trimestral de criminalidad", "estado": "provisional",
              "ultimo": extraer(ultimo)}
    if ultimo != "20254":
        salida["verificacion_2025"] = extraer("20254")
    (DATOS / "observaciones" / "balance.json").write_text(
        json.dumps(salida, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("OK: src/data/observaciones/balance.json")


if __name__ == "__main__":
    main()
