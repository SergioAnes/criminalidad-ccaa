# criminalidad-ccaa

Web estática con datos **oficiales** de criminalidad y justicia penal por comunidad autónoma:
Ministerio del Interior (Portal Estadístico de Criminalidad) e INE (Población condenada adulta y menor).
Cuarta web de la familia de `sanidad-ccaa`, `educacion-ccaa` y `presupuestos-ccaa` (mismo estilo y reglas).

- Auditoría de fuentes y decisiones aprobadas: `NOTES.md` (fase 0, 3/12/2026).
- Reglas para quien desarrolle: `CLAUDE.md`.

## Datos

```
python scripts/descargar.py          # originales -> datos-originales/ + manifest.json (URL, fecha, sha256)
python scripts/extraer_interior.py   # -> src/data/observaciones/interior.json (+ comprobaciones)
python scripts/extraer_ine.py        # -> src/data/observaciones/ine.json (+ reproduce las tasas del INE)
```
