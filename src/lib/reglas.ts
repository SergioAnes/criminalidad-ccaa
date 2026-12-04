// Reglas de comparabilidad y formato. Sin dependencias del DOM: se prueban con vitest.

export type Ruptura = {
  id: string; fuente: string; tablas: string[] | string; territorios: string[] | string;
  tipologias: string[] | string; desde: number | null; hasta?: number;
  comparable_con_anteriores: boolean | string; comparable_entre_territorios?: boolean;
  texto_fuente: string; enlace?: string; efecto_observado?: string; nota_sobre_datos?: string;
  /** «observado»: salto visible en los datos que la fuente no marca; se muestra como tal, sin atribuirle causa. */
  origen?: string;
  /** false: afecta solo a esas tipologías y sus hijos, no a sus grupos padre ni al total (reclasificación entre grupos). */
  afecta_a_grupos?: boolean;
  /** Años en que al territorio le falta un cuerpo policial: «antes» de `desde`, o «durante» [desde, hasta]. */
  cobertura_incompleta?: "antes" | "durante";
};
export type Fila = [number | null, number | null, number | null]; // valor, tasa, %
export type Series = Record<string, Record<string, Record<string, Fila>>>; // dim -> territorio -> año

export const ESPANA = "00";
export const CCAA17 = ["01","02","03","04","05","06","07","08","09","10","11","12","13","14","15","16","17"];

/** ¿Afecta la ruptura a este indicador, territorio y valor de la dimensión? */
export function afecta(r: Ruptura, tablas: string[], universo: string, ter: string, dim: string): boolean {
  const tablaOk = r.tablas === "todas" || r.tablas === "delitos sexuales" || r.fuente === "Todas"
    || (Array.isArray(r.tablas) && r.tablas.some((t) => tablas.includes(t)));
  if (!tablaOk) return false;
  if (r.fuente !== "Todas" && r.fuente !== universo) return false;
  const terOk = r.territorios === "todos" || (Array.isArray(r.territorios) && r.territorios.includes(ter));
  if (!terOk) return false;
  if (r.tablas === "delitos sexuales" || Array.isArray(r.tipologias)) {
    const tips = Array.isArray(r.tipologias) ? r.tipologias : [];
    if (r.afecta_a_grupos === false) return tips.some((t) => dim === t || dim.startsWith(t + "."));
    // En tipologías: afecta al grupo, a sus hijos, a sus grupos padre y al total (todos contienen la parte que cambia).
    return dim === "T" || tips.some((t) => dim === t || dim.startsWith(t + ".") || t.startsWith(dim + "."));
  }
  return true;
}

/** Rupturas que se cruzan al comparar dos años: empiezan en (lo, hi] o, si tienen `hasta`, terminan dentro
 *  (un año aislado como 2020 no es comparable ni con el anterior ni con el siguiente). */
export function rupturasEntre(rs: Ruptura[], tablas: string[], universo: string, ter: string, dim: string, a1: number, a2: number) {
  const [lo, hi] = a1 < a2 ? [a1, a2] : [a2, a1];
  const cruza = (a: number) => a > lo && a <= hi;
  return rs.filter((r) => r.desde !== null && (cruza(r.desde) || (r.hasta != null && cruza(r.hasta + 1)))
    && afecta(r, tablas, universo, ter, dim));
}

/** Rupturas por las que el dato de un territorio y año no se puede comparar con el de otras comunidades
 *  (le falta un cuerpo policial ese año o la tabla no lo cubre nunca). */
export function coberturaIncompleta(rs: Ruptura[], tablas: string[], universo: string, ter: string, dim: string, anio: number) {
  return rs.filter((r) => afecta(r, tablas, universo, ter, dim) && (
    (r.desde === null && r.comparable_entre_territorios === false)
    || (r.desde !== null && r.cobertura_incompleta === "antes" && anio < r.desde)
    || (r.desde !== null && r.cobertura_incompleta === "durante" && anio >= r.desde && anio <= (r.hasta ?? r.desde))));
}

/** Variación porcentual; null si no se puede calcular (falta dato, base cero o ruptura no comparable). */
export function variacion(v1: number | null | undefined, v2: number | null | undefined, rupturas: Ruptura[]):
  { valor: number | null; motivo: string | null; avisos: Ruptura[] } {
  const noComparables = rupturas.filter((r) => r.comparable_con_anteriores === false);
  const avisos = rupturas.filter((r) => r.comparable_con_anteriores !== false);
  if (noComparables.length) return { valor: null, motivo: "No comparable: cambio de cobertura de la fuente", avisos: noComparables };
  if (v1 == null || v2 == null) return { valor: null, motivo: "Sin dato", avisos };
  if (v1 === 0) return { valor: null, motivo: "No calculable (base cero)", avisos };
  return { valor: (v2 / v1 - 1) * 100, motivo: null, avisos };
}

const fmt0 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function formato(v: number | null | undefined, medida: "valor" | "tasa" | "pct"): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (medida === "valor") return fmt0.format(v);
  if (medida === "pct") return fmt1.format(v) + " %";
  return v < 10 ? fmt2.format(v) : fmt1.format(v);
}
export function formatoVar(v: number | null): string {
  if (v == null) return "—";
  const r = Math.round(v * 10) / 10; // el signo sigue a la cifra mostrada (nunca «−0,0 %»)
  return (r > 0 ? "+" : r < 0 ? "−" : "") + fmt1.format(Math.abs(r)) + " %";
}

/** Recuentos pequeños (cálculo propio, NOTES.md): aviso si N<20; sin tasa si N<5. */
export function calidad(n: number | null | undefined): "ok" | "aviso" | "oculta" {
  if (n == null) return "ok";
  if (n < 5) return "oculta";
  if (n < 20) return "aviso";
  return "ok";
}

/** Balance trimestral (D1): se muestra la variación que publica la fuente (redondeada por ella a 1 decimal),
 *  salvo que no sea comparable (ruptura) o no sea calculable (base cero: la fuente publica 100,0 % o 0,0 %). */
export function variacionBalance(anterior: number, actual: number, varFuente: number, rupturas: Ruptura[]) {
  const v = variacion(anterior, actual, rupturas);
  return v.valor == null ? v : { ...v, valor: varFuente };
}

/** Eje con valores redondos (1, 2, 2,5 o 5 × 10^k): el paso más pequeño que deja como mucho 5 tramos desde 0. */
export function ejeRedondo(maximo: number): { tope: number; marcas: number[] } {
  if (!(maximo > 0)) return { tope: 1, marcas: [0, 0.25, 0.5, 0.75, 1] };
  const pot = 10 ** Math.floor(Math.log10(maximo / 5));
  const paso = [1, 2, 2.5, 5, 10, 20].map((k) => k * pot).find((p) => Math.ceil(maximo / p - 1e-9) <= 5)!;
  const tope = Math.ceil(maximo / paso - 1e-9) * paso;
  const marcas = Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => Number((i * paso).toPrecision(12)));
  return { tope, marcas };
}
const fmtEje = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
export const formatoEje = (v: number, medida: "valor" | "tasa" | "pct") => fmtEje.format(v) + (medida === "pct" ? " %" : "");

/** Cambio entre dos años de la medida elegida: en % para el número y la tasa; en puntos para el «% del total»
 *  (una variación en % de un porcentaje confunde). Nunca se calcula si entre ambos años hay una ruptura no comparable. */
export function cambioEntre(v1: number | null | undefined, v2: number | null | undefined, medida: "valor" | "tasa" | "pct", rupturas: Ruptura[]) {
  const v = variacion(v1, v2, rupturas);
  if (medida !== "pct" || v.motivo?.startsWith("No comparable") || v1 == null || v2 == null) return v;
  return { valor: v2 - v1, motivo: null, avisos: v.avisos };
}
const fmtSigno1 = (v: number, suf: string) => { const r = Math.round(v * 10) / 10; return (r > 0 ? "+" : r < 0 ? "−" : "") + fmt1.format(Math.abs(r)) + suf; };
export const formatoCambio = (v: number | null, medida: "valor" | "tasa" | "pct") => v == null ? "—" : medida === "pct" ? fmtSigno1(v, " p.") : formatoVar(v);

/** Primer año desde el que el dato del territorio se puede comparar con `hasta` (sin ruptura no comparable entre medias);
 *  null si ninguno. */
export function primerAnioComparable(rs: Ruptura[], tablas: string[], universo: string, ter: string, dim: string, desde: number, hasta: number) {
  for (let a = desde; a < hasta; a++) {
    if (!rupturasEntre(rs, tablas, universo, ter, dim, a, hasta).some((r) => r.comparable_con_anteriores === false)) return a;
  }
  return null;
}

/** Umbral redondo para los colores del mapa de cambios: el valor de 1; 1,5; 2; 2,5; 3; 4; 5; 6; 7,5 × 10^k más cercano
 *  a la mediana de los cambios en valor absoluto. Así, más o menos la mitad de las comunidades caen en el tono claro
 *  y la otra mitad en el oscuro (aunque todas cambien en el mismo sentido). */
export function umbralCambio(cambios: number[]): number {
  const abs = cambios.map(Math.abs).sort((a, b) => a - b);
  const med = abs.length ? abs[Math.floor((abs.length - 1) / 2)] : 0;
  if (!(med > 0)) return 1;
  const k = Math.floor(Math.log10(med));
  const cands = [k - 1, k, k + 1].flatMap((e) => [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5].map((m) => Number((m * 10 ** e).toPrecision(6))));
  return cands.reduce((m, c) => Math.abs(Math.log(c / med)) < Math.abs(Math.log(m / med)) ? c : m);
}
