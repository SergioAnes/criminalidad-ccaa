"""Genera public/og.png (1200x630), la vista previa al compartir el enlace.

Mismo estilo que las otras webs de la familia: texto a la izquierda y, a la derecha, el mapa de la propia web con su dato
(infracciones penales registradas por 1.000 habitantes del último año, tramos y colores iguales que en la web). Todas las
cifras salen de public/datos/ (ejecutar antes preparar_web.py). Necesita Google Chrome para hacer la captura.

    python scripts/generar_og.py
"""
from __future__ import annotations

import html
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CHROME = [r"C:\Program Files\Google\Chrome\Application\chrome.exe", "google-chrome", "chromium"]
AZULES = ["#dbe7fb", "#a9c6f3", "#6f9ee6", "#3a73cf", "#1b4aa0"]  # los de App.tsx
MAPA_A_INE = {"AN": "01", "AR": "02", "AS": "03", "IB": "04", "CN": "05", "CB": "06", "CL": "07", "CM": "08", "CT": "09",
              "VC": "10", "EX": "11", "GA": "12", "MD": "13", "MC": "14", "NC": "15", "PV": "16", "RI": "17", "CE": "18", "ML": "19"}
SIGLAS = {"AN": "AND", "AR": "ARA", "AS": "AST", "IB": "BAL", "CN": "CAN", "CB": "CNT", "CL": "CYL", "CM": "CLM", "CT": "CAT",
          "VC": "VAL", "EX": "EXT", "GA": "GAL", "MD": "MAD", "MC": "MUR", "NC": "NAV", "PV": "PVA", "RI": "RIO"}
PEQUENAS = {"CB", "PV", "NC", "RI", "MD", "MC", "IB", "AS"}  # solo sigla: el valor no cabe
# Desplazamiento de la etiqueta (en unidades del mapa) donde el centro de la caja cae en la costa o sobre islas.
DESPL = {"VC": (5, 16)}


def coma(v: float) -> str:
    return f"{v:.1f}".replace(".", ",")


def main() -> None:
    mapa = json.loads((RAIZ / "src/data/mapa-ccaa.json").read_text(encoding="utf-8"))
    indice = json.loads((RAIZ / "public/datos/indice.json").read_text(encoding="utf-8"))
    hechos = json.loads((RAIZ / "public/datos/hechos.json").read_text(encoding="utf-8"))
    ind = next(i for i in indice["indicadores"] if i["id"] == "hechos")
    anio = str(ind["periodos"][1])
    tasa = {ter: hechos["T"][ter][anio][1] for ter in MAPA_A_INE.values() if hechos["T"].get(ter, {}).get(anio)}
    # Tramos como en la web: quintiles de las 17 comunidades (Ceuta y Melilla aparte, en gris).
    vals = sorted(v for t, v in tasa.items() if t not in ("18", "19") and v is not None)
    cortes = [vals[min(len(vals) - 1, int(q * len(vals)))] for q in (0.2, 0.4, 0.6, 0.8)]
    color = lambda v: AZULES[sum(v >= c for c in cortes)]
    rutas = []
    for r in mapa["regiones"]:
        ter = MAPA_A_INE.get(r["id"])
        if ter is None:
            rutas.append(f'<path d="{r["d"]}" fill="none" stroke="#dde3ec"/>')
            continue
        relleno = "#e3e8f0" if ter in ("18", "19") else color(tasa[ter])
        sigla = SIGLAS.get(r["id"], "")
        valor = "" if r["id"] in PEQUENAS or ter in ("18", "19") else coma(tasa[ter])
        oscuro = relleno in AZULES[3:]
        dx, dy = DESPL.get(r["id"], (0, 0))
        rutas.append(f'<path data-sigla="{sigla}" data-valor="{valor}" data-oscuro="{int(oscuro)}" data-dx="{dx}" data-dy="{dy}" d="{r["d"]}" '
                     f'fill="{relleno}" stroke="#ffffff" stroke-width="0.8"/>')
    m = mapa["marco"]
    espana = coma(hechos["T"]["00"][anio][1])
    pagina = f"""<!doctype html><html lang="es"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@600;700&display=block" rel="stylesheet">
<style>
  body {{ margin: 0; width: 1200px; height: 630px; background: #f4f6fa; color: #142033; font-family: Inter, sans-serif;
         display: grid; grid-template-columns: 500px 1fr; align-items: center; gap: 20px; padding: 0 56px 0 104px; box-sizing: border-box; }}
  .marca {{ color: #5b6578; font-weight: 600; font-size: 20px; margin: 0 0 14px; }}
  h1 {{ font: 700 50px/1.08 'Space Grotesk', sans-serif; letter-spacing: -.02em; margin: 0 0 22px; }}
  p.sub {{ color: #5b6578; font-size: 21px; line-height: 1.45; margin: 0; }}
  figure {{ margin: 0; }}
  svg {{ width: 100%; height: auto; display: block; }}
  figcaption {{ color: #5b6578; font-size: 15px; margin-top: 6px; text-align: right; }}
  text {{ font-family: Inter, sans-serif; text-anchor: middle; }}
</style></head><body>
<div><p class="marca">Criminalidad por comunidades</p>
<h1>Infracciones penales registradas por la policía en cada comunidad</h1>
<p class="sub">Delitos registrados, detenciones y condenas de las 17 comunidades, con datos oficiales del Ministerio del
Interior y del INE y su fuente.</p></div>
<figure><svg viewBox="0 0 {mapa["w"]} {mapa["h"]}" id="mapa">
<rect x="{m["x"]}" y="{m["y"]}" width="{m["w"]}" height="{m["h"]}" rx="6" fill="none" stroke="#c9d1dd" stroke-dasharray="4 3"/>
{"".join(rutas)}</svg>
<figcaption>{html.escape(ind["nombre"])} por 1.000 habitantes, {anio}.<br>España: {espana}. Fuente: Ministerio del Interior.</figcaption></figure>
<script>
  // Etiqueta en el centro de la mayor parte de cada comunidad (sin islas pequeñas).
  const svg = document.getElementById("mapa"), ns = "http://www.w3.org/2000/svg";
  for (const p of svg.querySelectorAll("path[data-sigla]")) {{
    if (!p.dataset.sigla) continue;
    const partes = p.getAttribute("d").split(/(?=M)/);
    let mejor = null, area = -1;
    for (const d of partes) {{ const q = document.createElementNS(ns, "path"); q.setAttribute("d", d); svg.appendChild(q);
      const b = q.getBBox(); q.remove(); if (b.width * b.height > area) {{ area = b.width * b.height; mejor = b; }} }}
    let cx = mejor.x + mejor.width / 2 + Number(p.dataset.dx), cy = mejor.y + mejor.height / 2 + Number(p.dataset.dy);
    if (p.dataset.sigla === "CAN") {{ cx = {m["x"]} + 30; cy = {m["y"]} + 20; }}
    const col = p.dataset.oscuro === "1" && p.dataset.sigla !== "CAN" ? "#ffffff" : "#142033";
    const t = document.createElementNS(ns, "text"); t.setAttribute("x", cx); t.setAttribute("y", cy - (p.dataset.valor ? 2 : -4));
    t.setAttribute("fill", col); t.setAttribute("font-size", "11"); t.setAttribute("font-weight", "700"); t.textContent = p.dataset.sigla; svg.appendChild(t);
    if (p.dataset.valor) {{ const v = document.createElementNS(ns, "text"); v.setAttribute("x", cx); v.setAttribute("y", cy + 11);
      v.setAttribute("fill", col); v.setAttribute("font-size", "10.5"); v.textContent = p.dataset.valor; svg.appendChild(v); }}
  }}
</script></body></html>"""
    chrome = next((c for c in CHROME if Path(c).exists() or shutil.which(c)), None)
    if chrome is None:
        raise SystemExit("No encuentro Google Chrome para hacer la captura")
    with tempfile.TemporaryDirectory() as tmp:
        fuente = Path(tmp) / "og.html"
        fuente.write_text(pagina, encoding="utf-8")
        salida = RAIZ / "public" / "og.png"
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1200,630",
                        "--virtual-time-budget=8000", f"--screenshot={salida}", fuente.as_uri()], check=True,
                       capture_output=True)
    print(f"OK: {salida.relative_to(RAIZ)} ({anio}, España {espana} por 1.000)")


if __name__ == "__main__":
    main()
