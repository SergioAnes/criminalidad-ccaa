import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const leer = (f: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "datos", f), "utf-8"));
const indice = leer("indice.json");
const r1 = (v: number) => Math.round(v * 10) / 10;

describe("cifras oficiales publicadas (no deben cambiar sin revisión)", () => {
  it("INE 2025: 306.237 condenados adultos; tasas 7,4 / 6,1 / 15,3 (nota de 14/07/2026)", () => {
    const c = leer("condenados.json");
    expect(c.Total["00"]["2025"][0]).toBe(306237);
    expect(c.Española["00"]["2025"][0]).toBe(214875);
    expect(r1(c.Total["00"]["2025"][1])).toBe(7.4);
    expect(r1(c.Española["00"]["2025"][1])).toBe(6.1);
    expect(r1(c.Extranjera["00"]["2025"][1])).toBe(15.3);
  });
  it("INE 2025: delitos por 1.000 adultos, Madrid 9,1, Cataluña 11,2, Ceuta 21,3, España 11,1", () => {
    const d = leer("delitos_condenados.json").Total;
    expect([d["13"], d["09"], d["18"], d["00"]].map((x) => r1(x["2025"][1]))).toEqual([9.1, 11.2, 21.3, 11.1]);
  });
  it("Interior 2025 consolidado: 2.472.325 infracciones; 2024: 2.454.206 (igual que el Balance)", () => {
    const h = leer("hechos.json").T["00"];
    expect(h["2025"][0]).toBe(2472325);
    expect(h["2024"][0]).toBe(2454206);
  });
  it("detenciones 2025: 619.249; extranjeros 245.602 (39,7 %); no extranjeros = diferencia", () => {
    expect(leer("detenciones.json").T["00"]["2025"][0]).toBe(619249);
    const e = leer("det_extranjeros.json").T["00"]["2025"];
    expect(e[0]).toBe(245602);
    expect(r1(e[2])).toBe(39.7);
    expect(leer("det_no_extranjeros.json").T["00"]["2025"][0]).toBe(619249 - 245602);
  });
});

describe("coherencia", () => {
  it("cada indicador tiene fuente con enlace, unidad, estado y avisos", () => {
    for (const i of indice.indicadores) {
      expect(i.url, i.id).toMatch(/^https:\/\//);
      expect(i.unidad && i.estado && i.avisos.length, i.id).toBeTruthy();
    }
  });
  it("sin tasas en los datos de detenciones (decisión D3)", () => {
    for (const id of ["detenciones", "det_extranjeros", "det_no_extranjeros", "det_pais"]) {
      expect(indice.indicadores.find((i: { id: string }) => i.id === id).tasa, id).toBeNull();
    }
  });
  it("la suma de las comunidades (con extranjero y desconocida) es el total de España, todos los años", () => {
    const h = leer("hechos.json").T;
    for (const a of Object.keys(h["00"])) {
      const suma = Object.entries(h).filter(([t]) => t !== "00").reduce((s, [, v]) => s + ((v as Record<string, number[]>)[a]?.[0] ?? 0), 0);
      expect(suma, a).toBe(h["00"][a][0]);
    }
  });
});
