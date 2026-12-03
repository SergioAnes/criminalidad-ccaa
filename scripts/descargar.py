"""Descarga los originales oficiales a datos-originales/<fuente>/<fecha>/ y anota URL, fecha y sha256 en manifest.json.

Uso: python scripts/descargar.py [interior] [ine]
Los originales no se editan nunca. Solo biblioteca estándar.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import sys
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGINALES = RAIZ / "datos-originales"
MANIFEST = ORIGINALES / "manifest.json"

PX = "https://estadisticasdecriminalidad.ses.mir.es/sec/jaxiPx/files/_px/es/px/{carpeta}/l0/{tabla}.px?nocab=1"
INE = "https://servicios.ine.es/wstempus/js/ES/DATOS_TABLA/{tabla}{filtro}"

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


def guardar(fuente: str, nombre: str, url: str, manifest: list) -> None:
    hoy = dt.date.today().isoformat()
    datos = bajar(url)
    ruta = ORIGINALES / fuente / hoy / nombre
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_bytes(datos)
    manifest.append({
        "fuente": fuente, "fichero": ruta.relative_to(ORIGINALES).as_posix(), "url": url,
        "fecha_captura": hoy, "bytes": len(datos), "sha256": hashlib.sha256(datos).hexdigest(),
    })
    print(f"  {fuente}/{nombre}: {len(datos):,} bytes")


def main() -> None:
    fuentes = sys.argv[1:] or ["interior", "ine"]
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else []
    if "interior" in fuentes:
        for tabla, carpeta in INTERIOR.items():
            guardar("interior", f"{tabla}.px", PX.format(carpeta=carpeta, tabla=tabla), manifest)
    if "ine" in fuentes:
        for clave, filtro in INE_TABLAS.items():
            guardar("ine", f"{clave}.json", INE.format(tabla=clave.split("_")[0], filtro=filtro), manifest)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
