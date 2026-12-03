"""Utilidades compartidas: manifest, territorios y lector PC-Axis."""
from __future__ import annotations

import hashlib
import itertools
import json
import re
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIGINALES = RAIZ / "datos-originales"
DATOS = RAIZ / "src" / "data"

# Código INE de comunidad (00 = España). Claves: nombre normalizado tal como lo escriben Interior e INE.
TERRITORIOS = {
    "00": ("España", ["total nacional"]),
    "01": ("Andalucía", ["andalucia"]),
    "02": ("Aragón", ["aragon"]),
    "03": ("Asturias", ["asturias (principado de)", "asturias, principado de"]),
    "04": ("Illes Balears", ["balears (illes)", "balears, illes"]),
    "05": ("Canarias", ["canarias"]),
    "06": ("Cantabria", ["cantabria"]),
    "07": ("Castilla y León", ["castilla y leon"]),
    "08": ("Castilla-La Mancha", ["castilla - la mancha", "castilla-la mancha"]),
    "09": ("Cataluña", ["cataluna"]),
    "10": ("Comunitat Valenciana", ["comunitat valenciana"]),
    "11": ("Extremadura", ["extremadura"]),
    "12": ("Galicia", ["galicia"]),
    "13": ("Comunidad de Madrid", ["madrid (comunidad de)", "madrid, comunidad de"]),
    "14": ("Región de Murcia", ["murcia (region de)", "murcia, region de"]),
    "15": ("Navarra", ["navarra (comunidad foral de)", "navarra, comunidad foral de"]),
    "16": ("País Vasco", ["pais vasco"]),
    "17": ("La Rioja", ["rioja (la)", "rioja, la"]),
    "18": ("Ceuta", ["ciudad autonoma de ceuta", "ceuta"]),
    "19": ("Melilla", ["ciudad autonoma de melilla", "melilla"]),
    "EX": ("En el extranjero", ["en el extranjero"]),
    "DE": ("Desconocida", ["desconocida", "desconocido"]),
}


def normaliza(texto: str) -> str:
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return " ".join(t.split())


_ALIAS = {a: cod for cod, (_, alias) in TERRITORIOS.items() for a in alias}


def territorio(etiqueta: str) -> str:
    cod = _ALIAS.get(normaliza(etiqueta))
    if cod is None:
        raise SystemExit(f"Territorio desconocido en la fuente: {etiqueta!r} (añadir alias en comun.py)")
    return cod


def ultimo_original(fuente: str, nombre: str) -> dict:
    """Entrada más reciente del manifest para ese fichero, comprobando que no ha cambiado (sha256)."""
    manifest = json.loads((ORIGINALES / "manifest.json").read_text(encoding="utf-8"))
    cands = [m for m in manifest if m["fuente"] == fuente and Path(m["fichero"]).name == nombre]
    if not cands:
        raise SystemExit(f"Falta {fuente}/{nombre}: ejecuta python scripts/descargar.py {fuente}")
    m = max(cands, key=lambda m: m["fecha_captura"])
    ruta = ORIGINALES / m["fichero"]
    if hashlib.sha256(ruta.read_bytes()).hexdigest() != m["sha256"]:
        raise SystemExit(f"{ruta}: el sha256 no coincide con el manifest (los originales no se editan)")
    return {**m, "ruta": ruta}


def leer_px(ruta: Path) -> dict:
    """Lee un PC-Axis de Interior (CHARSET ANSI = cp1252). Devuelve claves, dimensiones y celdas."""
    raw = ruta.read_bytes()
    texto = raw.decode("utf-8" if b'CHARSET="UTF' in raw[:500] else "cp1252")
    sentencias, actual, dentro = [], [], False
    for ch in texto:
        if ch == '"':
            dentro = not dentro
        if ch == ";" and not dentro:
            sentencias.append("".join(actual).strip())
            actual = []
        else:
            actual.append(ch)
    k: dict = {}
    for s in sentencias:
        if "=" not in s:
            continue
        a, b = s.split("=", 1)
        a = a.strip()
        if a == "DATA":
            k["DATA"] = b
            continue
        vals = re.findall(r'"((?:[^"]|"")*)"', b)
        k[a] = vals if vals else b.strip()
    orden = list(k.get("STUB", [])) + list(k.get("HEADING", []))
    dims = [(d, [v.strip() for v in k[f'VALUES("{d}")']]) for d in orden]
    tokens = [t.strip('"') for t in re.findall(r'"[^"]*"|[^\s"]+', k["DATA"])]
    n = 1
    for _, v in dims:
        n *= len(v)
    if len(tokens) != n:
        raise SystemExit(f"{ruta.name}: {len(tokens)} celdas, se esperaban {n}")
    celdas = {}
    for combo, t in zip(itertools.product(*[v for _, v in dims]), tokens):
        celdas[combo] = t
    # Una nota PX es un solo texto partido en líneas de ancho fijo (a veces a mitad de palabra): se une sin separador.
    nota = " ".join("".join(v) if isinstance(v, list) else v for kk, v in k.items() if kk.startswith("NOTE"))
    return {"titulo": " ".join(k.get("TITLE", [])), "creacion": "".join(k.get("CREATION-DATE", [])),
            "dims": dims, "celdas": celdas, "nota": " ".join(nota.split())}


def numero(t: str) -> float | None:
    """Celda PX a número. Interior no publica marcas de ausencia: cualquier otra cosa detiene el script."""
    try:
        return float(t)
    except ValueError:
        raise SystemExit(f"Celda no numérica inesperada: {t!r} (revisar si la fuente ha empezado a marcar ausencias)")
