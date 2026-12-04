import { describe, expect, it } from "vitest";
import rupturas from "../src/data/rupturas.json";
import { calidad, cambioEntre, coberturaIncompleta, ejeRedondo, formatoCambio, formatoVar, primerAnioComparable, umbralCambio, rupturasEntre, variacion, variacionBalance, type Ruptura } from "../src/lib/reglas";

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
  it("cada ruptura tiene texto literal de la fuente; las observadas, además, el efecto en cifras", () => {
    for (const r of R) expect(r.texto_fuente.length).toBeGreaterThan(20);
    for (const r of R.filter((x) => x.origen === "observado")) expect(r.efecto_observado?.length ?? 0).toBeGreaterThan(20);
  });
  it("Mossos 2020 en hechos conocidos: solo los robos que cita la nota (y sus grupos), no los hurtos", () => {
    const ids = (dim: string) => rupturasEntre(R, ["01001"], "Interior", "09", dim, 2019, 2020).map((r) => r.id);
    expect(ids("5.3.1")).toContain("mossos-2020-hechos");
    expect(ids("T")).toContain("mossos-2020-hechos");
    expect(ids("5.1")).not.toContain("mossos-2020-hechos");
    expect(ids("5.1")).not.toContain("mossos-2020");
    expect(variacion(192053, 110685, rupturasEntre(R, ["01001"], "Interior", "09", "5.1", 2019, 2020)).valor).not.toBeNull();
  });
  it("hueco de 2020 en robos en vehículos de Cataluña: no comparable ni con 2019 ni con 2021", () => {
    for (const [a, b] of [[2019, 2020], [2020, 2021]]) {
      expect(variacion(1, 2, rupturasEntre(R, ["01001"], "Interior", "09", "5.2.1", a, b)).valor).toBeNull();
    }
    expect(variacion(1, 2, rupturasEntre(R, ["01001"], "Interior", "09", "5.2.1", 2021, 2022)).valor).not.toBeNull();
  });
  it("reforma penal 2015 en «otros contra las personas»: bloquea 2014→2015 y 2015→2016, no el total", () => {
    const id = "reforma-penal-2015-tipologias";
    expect(rupturasEntre(R, ["01001"], "Interior", "13", "1.4", 2015, 2016).some((r) => r.id === id)).toBe(true);
    expect(rupturasEntre(R, ["01001"], "Interior", "13", "1.4", 2016, 2017).some((r) => r.id === id)).toBe(false);
    expect(rupturasEntre(R, ["01001"], "Interior", "13", "T", 2014, 2015).some((r) => r.id === id)).toBe(false);
    expect(rupturasEntre(R, ["01001"], "Interior", "13", "1", 2014, 2015).some((r) => r.id === id)).toBe(false);
  });
  it("detenciones 2010→2011: no comparable salvo en Cataluña y País Vasco", () => {
    expect(variacion(1, 2, rupturasEntre(R, ["03001"], "Interior", "01", "T", 2010, 2011)).valor).toBeNull();
    expect(variacion(1, 2, rupturasEntre(R, ["03001"], "Interior", "09", "T", 2010, 2011)).valor).not.toBeNull();
  });
});

describe("cobertura incompleta entre comunidades", () => {
  const ids = (t: string[], ter: string, dim: string, a: number) => coberturaIncompleta(R, t, "Interior", ter, dim, a).map((r) => r.id);
  it("Cataluña sin Mossos en detenciones hasta 2019; País Vasco sin Ertzaintza (investigados) hasta 2024", () => {
    expect(ids(["03001"], "09", "T", 2019)).toContain("mossos-2020");
    expect(ids(["03001"], "09", "T", 2020)).not.toContain("mossos-2020");
    expect(ids(["03001"], "16", "T", 2024)).toContain("ertzaintza-investigados-2025");
    expect(ids(["03001"], "16", "T", 2025)).toHaveLength(0);
    expect(ids(["03001"], "13", "T", 2019)).toHaveLength(0);
  });
  it("esclarecidos del País Vasco: siempre incompleto (sin Ertzaintza)", () => {
    expect(ids(["02001"], "16", "T", 2025)).toContain("esclarecidos-sin-ertzaintza");
  });
  it("hueco de vehículos: solo 2020", () => {
    expect(ids(["01001"], "09", "5.2.1", 2020)).toContain("cataluna-vehiculos-2020");
    expect(ids(["01001"], "09", "5.2.1", 2021)).not.toContain("cataluna-vehiculos-2020");
    expect(ids(["01001"], "09", "5.1", 2020)).toHaveLength(0);
  });
  it("robos en vehículos del País Vasco: no comparables con otras comunidades en ningún año; su grupo y el total sí", () => {
    expect(ids(["01001"], "16", "5.2.1", 2012)).toContain("pais-vasco-vehiculos");
    expect(ids(["01001"], "16", "5.2", 2025)).toHaveLength(0);
    expect(ids(["01001"], "16", "T", 2025)).toHaveLength(0);
    expect(variacion(1, 2, rupturasEntre(R, ["01001"], "Interior", "16", "5.2.1", 2024, 2025)).valor).not.toBeNull();
  });
  it("las reformas legales no hacen incompleta a ninguna comunidad", () => {
    expect(ids(["01001"], "13", "1.4", 2014)).toHaveLength(0);
  });
});

describe("eje redondo", () => {
  it("marcas redondas que cubren el máximo", () => {
    expect(ejeRedondo(109723).marcas).toEqual([0, 25000, 50000, 75000, 100000, 125000]);
    expect(ejeRedondo(61.1).marcas).toEqual([0, 20, 40, 60, 80]);
    expect(ejeRedondo(0.9).marcas).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(ejeRedondo(2472325).marcas).toEqual([0, 500000, 1000000, 1500000, 2000000, 2500000]);
    expect(ejeRedondo(39.7).tope).toBeGreaterThanOrEqual(39.7);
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

describe("comparar dos años", () => {
  it("primer año comparable: hechos de España, 2021 (Mossos desde 2020 y hueco de 2020 en robos en vehículos)", () => {
    expect(primerAnioComparable(R, ["01001"], "Interior", "00", "T", 2010, 2025)).toBe(2021);
  });
  it("detenciones de España en 2025 no se comparan con ningún año anterior (Ertzaintza)", () => {
    expect(primerAnioComparable(R, DET, "Interior", "00", "T", 2010, 2025)).toBeNull();
    expect(primerAnioComparable(R, DET, "Interior", "13", "T", 2010, 2025)).toBe(2011);
  });
  it("cruzar una ruptura bloquea el cambio aunque los extremos estén lejos", () => {
    const rs = rupturasEntre(R, DET, "Interior", "13", "T", 2010, 2024);
    expect(cambioEntre(100, 120, "tasa", rs).valor).toBeNull();
  });
  it("en «% del total» el cambio va en puntos, no en %", () => {
    expect(cambioEntre(10, 12.5, "pct", []).valor).toBe(2.5);
    expect(formatoCambio(2.46, "pct")).toBe("+2,5 p.");
    expect(formatoCambio(-0.04, "pct")).toBe("0,0 p.");
    expect(formatoCambio(12.34, "tasa")).toBe("+12,3 %");
  });
  it("umbral redondo de los colores: el valor redondo más cercano a la mediana del cambio absoluto", () => {
    expect(umbralCambio([-3, 4, 12, -30, 1])).toBe(4);
    expect(umbralCambio([0.3, -0.2, 0.4])).toBe(0.3);
    expect(umbralCambio([36.4, 34.4, 29.3, 28.8, 27.7, 8, 7])).toBe(30); // todas suben: aun así, dos tonos
    expect(umbralCambio([0, 0, 1])).toBe(1);
    expect(umbralCambio([])).toBe(1);
  });
});
