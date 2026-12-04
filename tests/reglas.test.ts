import { describe, expect, it } from "vitest";
import rupturas from "../src/data/rupturas.json";
import { calidad, formatoVar, rupturasEntre, variacion, variacionBalance, type Ruptura } from "../src/lib/reglas";

const R = rupturas as Ruptura[];
const DET = ["03001"];

describe("rupturas de serie", () => {
  it("menores (03003): Cataluña 2019→2020 no es comparable (entrada de los Mossos)", () => {
    const rs = rupturasEntre(R, ["03003"], "Interior", "09", "T", 2019, 2020);
    expect(variacion(60, 3886, rs).valor).toBeNull();
  });
  it("un cambio en una subtipología bloquea también sus grupos padre y el total, no los grupos hermanos", () => {
    const afectadas = (dim: string) => rupturasEntre(R, DET, "Interior", "16", dim, 2015, 2016).some((r) => r.id === "ertzaintza-homicidios-2016");
    expect(["1.1.1", "1.1", "1", "T"].map(afectadas)).toEqual([true, true, true, true]);
    expect(["1.2", "5", "1.1.1"].map((d) => afectadas(d) && d !== "1.1.1")).toEqual([false, false, false]);
    expect(rupturasEntre(R, DET, "Interior", "13", "1.1.1", 2015, 2016).some((r) => r.id === "ertzaintza-homicidios-2016")).toBe(false);
  });
  it("la ampliación de cobertura de 05001 en 2015 bloquea la variación solo en los territorios afectados", () => {
    for (const ter of ["09", "16", "00", "13"]) {
      const rs = rupturasEntre(R, ["05001"], "Interior", ter, "TOTAL grupo penal", 2014, 2015);
      expect(rs.some((r) => r.comparable_con_anteriores === false)).toBe(ter !== "13");
    }
  });
  it("País Vasco 2024→2025 en detenciones no es comparable (Ertzaintza)", () => {
    const rs = rupturasEntre(R, DET, "Interior", "16", "T", 2024, 2025);
    expect(rs.map((r) => r.id)).toContain("ertzaintza-investigados-2025");
    expect(variacion(7565, 38776, rs).valor).toBeNull();
  });
  it("España 2024→2025 en detenciones tampoco (incluye al País Vasco)", () => {
    expect(variacion(576265, 619249, rupturasEntre(R, DET, "Interior", "00", "T", 2024, 2025)).valor).toBeNull();
  });
  it("Madrid 2024→2025 sí es comparable", () => {
    const v = variacion(98301, 100990, rupturasEntre(R, DET, "Interior", "13", "T", 2024, 2025));
    expect(v.valor).toBeCloseTo(2.735, 2);
  });
  it("Cataluña 2019→2020 (Mossos) no es comparable; Andalucía sí, con aviso de pandemia", () => {
    expect(variacion(1, 2, rupturasEntre(R, ["03007"], "Interior", "09", "TOTAL", 2019, 2020)).valor).toBeNull();
    const a = variacion(1, 2, rupturasEntre(R, ["03007"], "Interior", "01", "TOTAL", 2019, 2020));
    expect(a.valor).not.toBeNull();
    expect(a.avisos.map((r) => r.id)).toContain("pandemia-2020");
  });
  it("estafas informáticas 2014→2015: afecta a 5.5.1, a su grupo y al total, no a hurtos", () => {
    const hechos = ["01001"];
    expect(rupturasEntre(R, hechos, "Interior", "09", "5.5.1", 2014, 2015).some((r) => r.id === "ciber-estafas-2015")).toBe(true);
    expect(rupturasEntre(R, hechos, "Interior", "09", "T", 2014, 2015).some((r) => r.id === "ciber-estafas-2015")).toBe(true);
    expect(rupturasEntre(R, hechos, "Interior", "09", "5.1", 2014, 2015).some((r) => r.id === "ciber-estafas-2015")).toBe(false);
  });
  it("las rupturas de Interior no afectan al INE", () => {
    expect(rupturasEntre(R, ["25704"], "INE", "16", "Total", 2024, 2025).some((r) => r.fuente === "Interior")).toBe(false);
  });
  it("cada ruptura tiene texto literal de la fuente", () => {
    for (const r of R) expect(r.texto_fuente.length).toBeGreaterThan(20);
  });
});

describe("cálculos", () => {
  it("base cero o sin dato: no calculable (no 0 ni infinito)", () => {
    expect(variacion(0, 5, []).valor).toBeNull();
    expect(variacion(null, 5, []).valor).toBeNull();
    expect(variacion(5, 0, []).valor).toBe(-100); // un cero publicado es un dato
  });
  it("formato de variación sin «−0,0 %»", () => {
    expect(formatoVar(-0.04)).toBe("0,0 %");
    expect(formatoVar(2.735)).toBe("+2,7 %");
    expect(formatoVar(-8.1)).toBe("−8,1 %");
  });
  it("recuentos pequeños", () => {
    expect(calidad(4)).toBe("oculta");
    expect(calidad(19)).toBe("aviso");
    expect(calidad(20)).toBe("ok");
  });
});

describe("variación del Balance trimestral", () => {
  it("usa la cifra de la fuente (su redondeo) cuando es calculable", () => {
    expect(variacionBalance(16, 11, -31.3, []).valor).toBe(-31.3);
  });
  it("con base cero no reproduce el 100,0 % de la fuente", () => {
    const v = variacionBalance(0, 3, 100, []);
    expect(v.valor).toBeNull();
    expect(v.motivo).toMatch(/base cero/);
  });
});
