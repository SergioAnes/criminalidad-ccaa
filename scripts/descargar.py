"""Descarga los originales oficiales a datos-originales/<fuente>/<fecha>/ y anota URL, fecha y sha256 en manifest.json.

Uso: python scripts/descargar.py [interior] [ine] [balance] [metodologia]
Los originales no se editan nunca. Solo biblioteca estándar.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGINALES = RAIZ / "datos-originales"
MANIFEST = ORIGINALES / "manifest.json"

PX = "https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/files/_px/es/px/{carpeta}/l0/{tabla}.px?nocab=1"
INE = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{tabla}{filtro}"
DOCUMENTOS = "https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/dam/jcr:"
METODOLOGIAS = {
    "hechos": DOCUMENTOS + "87394ffd-e01e-4332-ac0b-2cae4d852fc9/02_01_Metodolog%C3%ADa_Hechos%20Conocidos%202026.pdf",
    "esclarecidos": DOCUMENTOS + "bcd88e41-d513-4f15-8676-860c7980222f/02_02_Metodolog%C3%ADa_Hechos%20Esclarecidos%202026.pdf",
    "detenciones": DOCUMENTOS + "9cd5a1e5-5ca5-45bc-92ab-ed75d8ce5a15/02_03_Metodolog%C3%ADa_Detenciones_e_investigados%202026.pdf",
    "ciber": DOCUMENTOS + "d96d4063-98d8-4647-8c76-d46a331a4ba3/03_Metodolog%C3%ADa_Cibercriminalidad%202026.pdf",
    "adultos": "https://www.ine.es/metodologia/t18/t1830466.pdf",
    "menores": "https://www.ine.es/metodologia/t18/t1830467.pdf",
}

# Interior: tablas por CCAA (impares). Ver NOTES.md, sección 2.1.
INTERIOR = {
    "01001": "Datos1",  # hechos conocidos
    "02001": "Datos2",  # hechos esclarecidos
    "03001": "Datos3",  # detenciones e investigados
    "03003": "Datos3",  # ídem menores × nacionalidad × sexo
    "03005": "Datos3",  # ídem extranjeros × tipología × sexo
    "03007": "Datos3",  # ídem extranjeros × país × sexo
    "03009": "Datos3",  # ídem × edad × sexo (cobertura distinta)
    "05001": "Datos5",  # cibercriminalidad, hechos conocidos
}
# INE: población condenada y denominadores (ECP). nult=20 cubre toda la serie actual (2013-2025).
INE_TABLAS = {
    "25704": "?nult=20",  # adultos: CCAA × sexo × nacionalidad (personas)
    "26021": "?nult=20",  # adultos: delitos por CCAA × nacionalidad
    "26017": "?nult=20",  # adultos: delitos por CCAA × tipo
    "25645": "?nult=20",  # adultos: sexo × edad × nacionalidad (nacional)
    "26014": "?nult=20",  # adultos: delitos por tipo × nacionalidad (nacional)
    "25743": "?nult=20",  # menores: CCAA × sexo × nacionalidad
    # Población residente (ECP), edad simple: 18+ y 14-17
    "59238": "?tv=18:451&nult=60",          # CCAA × edad simple, ambos sexos (trimestral)
    # Nacional × edad simple × nacionalidad × sexo (la API limita el volumen: una consulta por combinación)
    "56938_total_t": "?tv=431:16420&tv=141:16420&tv=18:451&nult=56",
    "56938_total_h": "?tv=431:16420&tv=141:16420&tv=18:452&nult=56",
    "56938_total_m": "?tv=431:16420&tv=141:16420&tv=18:453&nult=56",
    "56938_espanola_t": "?tv=431:16420&tv=141:21386&tv=18:451&nult=56",
    "56938_espanola_h": "?tv=431:16420&tv=141:21386&tv=18:452&nult=56",
    "56938_espanola_m": "?tv=431:16420&tv=141:21386&tv=18:453&nult=56",
    "56938_extranjera_t": "?tv=431:16420&tv=141:274512&tv=18:451&nult=56",
    "56938_extranjera_h": "?tv=431:16420&tv=141:274512&tv=18:452&nult=56",
    "56938_extranjera_m": "?tv=431:16420&tv=141:274512&tv=18:453&nult=56",
}


def bajar(url: str) -> bytes:
    ultimo = None
    for intento in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (criminalidad-ccaa)"})
            with urllib.request.urlopen(req, timeout=300) as r:
                datos = r.read()
            if datos.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
                raise RuntimeError("la fuente devolvió una página HTML (error o bloqueo), no datos")
            if datos[:12].startswith(b'{"status"'):
                raise RuntimeError(datos.decode("utf-8", "replace"))
            return datos
        except Exception as e:  # noqa: BLE001
            ultimo = e
            time.sleep(3 * (intento + 1))
    raise SystemExit(f"No se pudo descargar {url}: {ultimo}")


# Balance trimestral (provisional, D1): la página de Balances enlaza cada trimestre (/DatosBalanceAnt/AAAAT/) a un
# índice que lista sus PC-Axis (CCAA, provincias, municipios). El último trimestre vive en /DatosBalanceAct/.
PORTAL = "https://estadisticasdecriminalidad.ses.mir.es"
BALANCES = PORTAL + "/publico/portalestadistico/balances.html"
INDICE_BALANCE = PORTAL + "/sec/dynPx/inebase/index.htm?type=pcaxis&path=/DatosBalanceAnt/{trimestre}/&file=pcaxis"
CIERRE_VERIFICADO = "20254"  # 4.º trimestre de 2025: se comprueba contra el PDF del Balance (NOTES.md, sección 5)


def bajar_html(url: str, marca: str) -> str:
    """Página HTML del Portal. La portada puede devolver «Error 403» con código 200: sin la marca esperada, es un fallo."""
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (criminalidad-ccaa)"})
    with urllib.request.urlopen(req, timeout=120) as r:
        texto = r.read().decode("utf-8", "replace")
    if marca not in texto or "Error 403" in texto:
        raise SystemExit(f"{url}: la página no tiene el contenido esperado ({marca!r}); posible bloqueo o cambio del Portal")
    return texto


def balance_ccaa(trimestre: str) -> str:
    """URL del PC-Axis por CCAA del trimestre AAAAT (se comprueba al leerlo: SUBJECT-AREA termina en «CCAA»)."""
    indice = bajar_html(INDICE_BALANCE.format(trimestre=trimestre), "Balance")
    enlaces = re.findall(r"Tabla\.htm\?path=/(DatosBalance\w+)/l0/&amp;file=(\w+)\.px", indice)
    for carpeta, fichero in enlaces:
        url = PX.format(carpeta=carpeta, tabla=fichero)
        cab = bajar(url)[:600].decode("cp1252", "replace")
        if re.search(r'SUBJECT-AREA="[^"]*CCAA"', cab) and f"{trimestre[:4]} - {trimestre[4]}" in cab:
            return url
    raise SystemExit(f"Balance {trimestre}: no se encuentra la tabla por comunidades autónomas")


def ultimo_trimestre() -> str:
    trimestres = re.findall(r"/DatosBalanceAnt/(\d{4}[1-4])/", bajar_html(BALANCES, "Balance trimestral"))
    if not trimestres:
        raise SystemExit("La página de Balances no enlaza ningún trimestre")
    return max(trimestres)


def guardar(fuente: str, nombre: str, url: str, manifest: list) -> None:
    hoy = dt.date.today().isoformat()
    datos = bajar(url)
    if nombre.endswith(".pdf") and not datos.startswith(b"%PDF-"):
        raise SystemExit(f"{url}: la respuesta no es un PDF")
    ruta = ORIGINALES / fuente / hoy / nombre
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_bytes(datos)
    manifest.append({
        "fuente": fuente, "fichero": ruta.relative_to(ORIGINALES).as_posix(), "url": url,
        "fecha_captura": hoy, "bytes": len(datos), "sha256": hashlib.sha256(datos).hexdigest(),
    })
    print(f"  {fuente}/{nombre}: {len(datos):,} bytes")


def main() -> None:
    fuentes = sys.argv[1:] or ["interior", "ine", "balance", "metodologia"]
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else []
    if "interior" in fuentes:
        for tabla, carpeta in INTERIOR.items():
            guardar("interior", f"{tabla}.px", PX.format(carpeta=carpeta, tabla=tabla), manifest)
    if "ine" in fuentes:
        for clave, filtro in INE_TABLAS.items():
            guardar("ine", f"{clave}.json", INE.format(tabla=clave.split("_")[0], filtro=filtro), manifest)
        # Fecha de la última actualización de cada tabla en el INE (se muestra junto a la fuente).
        for op in ("CONA", "CONM"):
            guardar("ine", f"tablas_{op}.json", f"https://servicios.ine.es/wstempus/js/ES/TABLAS_OPERACION/{op}", manifest)
    if "balance" in fuentes:
        for t in sorted({ultimo_trimestre(), CIERRE_VERIFICADO}):
            guardar("balance", f"balance_{t}_ccaa.px", balance_ccaa(t), manifest)
    if "metodologia" in fuentes:
        for clave, url in METODOLOGIAS.items():
            guardar("metodologia", f"{clave}.pdf", url, manifest)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
