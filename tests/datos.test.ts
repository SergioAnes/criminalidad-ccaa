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

describe("detenciones e investigados de 14 a 17 años (03003)", () => {
  it("2025: 25.701; española + extranjera = total en cada territorio, año y tipología", () => {
    const t = leer("det_menores.json"), e = leer("det_menores_ext.json"), s = leer("det_menores_esp.json");
    expect(t.T["00"]["2025"][0]).toBe(25701);
    for (const tip of Object.keys(t)) for (const ter of Object.keys(t[tip])) for (const a of Object.keys(t[tip][ter]))
      expect(e[tip][ter][a][0] + s[tip][ter][a][0], `${tip} ${ter} ${a}`).toBe(t[tip][ter][a][0]);
  });
  it("sin tasas (D3) y con la definición de menor de la metodología de Interior", () => {
    for (const id of ["det_menores", "det_menores_ext", "det_menores_esp"]) {
      const i = indice.indicadores.find((x: { id: string }) => x.id === id);
      expect(i.tasa, id).toBeNull();
      expect(i.ficha.definicion, id).toMatch(/14 a 17 años/);
    }
    expect(indice.indicadores.find((x: { id: string }) => x.id === "condenados_menores").ficha.definicion).toMatch(/^El INE/);
  });
});

describe("tasa de condenados ajustada por edad y sexo (D5, España)", () => {
  const aj = leer("ajuste_edad_sexo.json");
  const f = (a: number, n: string) => aj.filas.find((x: [number, string]) => x[0] === a && x[1] === n);
  it("la bruta de 2025 reproduce al INE (7,4 / 6,1 / 15,3) y los casos coinciden con 25704", () => {
    expect(["Total", "Española", "Extranjera"].map((n) => r1(f(2025, n)[4]))).toEqual([7.4, 6.1, 15.3]);
    expect(["Total", "Española", "Extranjera"].map((n) => f(2025, n)[2])).toEqual([306237, 214875, 91362]);
  });
  it("en el total la ajustada es igual a la bruta (es la población estándar), todos los años", () => {
    for (const x of aj.filas.filter((y: [number, string]) => y[1] === "Total")) expect(x[5]).toBeCloseTo(x[4], 10);
  });
});

describe("Balance trimestral (provisional, D1)", () => {
  const obs = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "src", "data", "observaciones", "balance.json"), "utf-8"));
  const total = (b: { filas: [string, string, number, number, number][] }, ter: string, cat = "T") => b.filas.find((f) => f[0] === ter && f[1] === cat)!;
  it("el PC-Axis del 4.º trimestre de 2025 reproduce el PDF: 2.474.156; Andalucía 416.669; Cataluña 495.742; Madrid 392.168", () => {
    const v = obs.verificacion_2025 ?? obs.ultimo;
    expect(v.trimestre).toBe("20254");
    expect(total(v, "00")[3]).toBe(2474156);
    expect(total(v, "00", "conv")[3]).toBe(1984908);
    expect(total(v, "00", "ciber")[3]).toBe(489248);
    expect(["01", "09", "13"].map((t) => total(v, t)[3])).toEqual([416669, 495742, 392168]);
    expect(total(v, "00")[2]).toBe(2454206); // 2024: igual que el Portal consolidado
  });
  it("es un bloque aparte: no está entre los indicadores anuales y se marca provisional", () => {
    const b = leer("balance.json");
    expect(b.estado).toBe("provisional");
    expect(indice.balance.trimestre).toBe(b.trimestre);
    expect(indice.indicadores.some((i: { id: string }) => i.id.startsWith("balance"))).toBe(false);
  });
  it("con base cero la fuente publica 100,0 %: se registra para no reproducirlo", () => {
    const b = leer("balance.json");
    for (const [ter, cat] of b.base_cero) expect(total(b, ter, cat)[2]).toBe(0);
  });
});

describe("coherencia", () => {
  it("cada ficha enlaza la metodología descargada y distingue definición, medida y límites", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "datos-originales", "manifest.json"), "utf8"));
    for (const i of indice.indicadores) {
      expect([i.ficha.mide, i.ficha.limite, i.ficha.definicion].every(Boolean), i.id).toBe(true);
      expect(manifest).toContainEqual(expect.objectContaining({ fuente: "metodologia", url: i.ficha.url, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) }));
    }
  });
  it("el resumen territorial reproduce la fila del total (número, tasa y %) de cada serie, territorio y año", () => {
    const resumen = leer("resumen.json");
    expect(Object.keys(resumen).sort()).toEqual(indice.indicadores.map((i: { id: string }) => i.id).sort());
    for (const i of indice.indicadores) {
      const datos = leer(i.id + ".json")[i.dimension.defecto];
      const esperado = Object.fromEntries(indice.territorios.filter((t: { mapa: string | null }) => t.mapa)
        .map(({ cod }: { cod: string }) => [cod, Object.fromEntries(Object.entries(datos[cod] as Record<string, number[]>)
          .map(([anio, fila]) => [anio, fila]))]));
      expect(resumen[i.id], i.id).toEqual(esperado);
    }
  });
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
