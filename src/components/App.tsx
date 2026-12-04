"use client";

import { useEffect, useState } from "react";
import mapa from "@/data/mapa-ccaa.json";
import {
  CCAA17, ESPANA, calidad, cambioEntre, coberturaIncompleta, ejeRedondo, formato, formatoCambio, formatoEje, formatoVar, primerAnioComparable,
  rupturasEntre, umbralCambio, variacion, variacionBalance,
  type Ruptura, type Series,
} from "@/lib/reglas";

type Valor = { cod: string; etiqueta: string; nivel: number };
type Indicador = {
  id: string; nombre: string; tema: string; universo: string; unidad: string; tabla: string; tablas_rupturas: string[];
  fuente: string; url: string; estado: string; fecha_fuente?: string; fecha_captura: string; nota_fuente?: string;
  url_2?: string; ficha: { mide: string; limite: string; definicion: string; url: string };
  calculo_propio?: boolean; formula?: string; lugar?: string; sin_ranking?: boolean;
  dimension: { nombre: string; valores: Valor[]; defecto: string };
  tasa: string | null; pct?: string; avisos: string[]; periodos: [number, number];
};
type Territorio = { cod: string; nombre: string; mapa: string | null };
type BalanceResumen = { trimestre: string; etiqueta: string; meses: string; anio: number; fecha_captura: string; fecha_fichero_fuente?: string };
type Indice = { actualizado: string; territorios: Territorio[]; indicadores: Indicador[]; balance: BalanceResumen; rupturas: Ruptura[] };
type Balance = BalanceResumen & {
  anio_anterior: number; periodos: [string, string]; titulo: string; tabla: string; url: string; pagina: string;
  fecha_fichero_fuente: string; nota_fuente: string; unidad: string; fuente: string; estado: string; avisos: string[];
  categorias: { codigo: string; etiqueta: string; nivel: number; padre: string | null }[]; filas: [string, string, number, number, number][];
};
type Medida = "valor" | "tasa" | "pct";
/** `desde`: null = un año; un año = modo «Comparar años» (mapa, comparación y tabla muestran el cambio desde ese año). */
type Estado = { vista: string; ind: string; dim: string; anio: number; medida: Medida; ter: string; desde: number | null };
type Cambio = { valor: number | null; motivo: string | null; avisos: Ruptura[]; pequeno?: boolean };

// Nombre corto en los botones (el tema ya da el contexto); el completo va en el título del mapa y en la ayuda del botón.
const CORTOS: Record<string, string> = {
  hechos: "Infracciones registradas", ciber: "Cibercriminalidad", esclarecidos: "Hechos esclarecidos",
  detenciones: "Total", det_extranjeros: "Nacionalidad extranjera", det_no_extranjeros: "No extranjeros (cálculo propio)",
  det_pais: "Extranjeros por país", det_menores: "De 14 a 17 años", det_menores_ext: "14 a 17 años, extranjera",
  det_menores_esp: "14 a 17 años, española", condenados: "Personas adultas", condenados_menores: "De 14 a 17 años",
  delitos_condenados: "Delitos (adultos)",
};
const AZULES = ["#dbe7fb", "#a9c6f3", "#6f9ee6", "#3a73cf", "#1b4aa0"];
const VISTAS = { datos: "Datos", comunidad: "Tu comunidad", trimestre: "Último trimestre (provisional)", metodo: "Cómo leer los datos" };
// La pestaña del Balance dice qué periodo cubre (acumulado del año), no «último trimestre»: cambia sola con cada Balance.
const hastaMes = (b: BalanceResumen) => `${b.anio} hasta ${b.meses.split("-").pop()}`;
const vistaNombre = (v: string, b: BalanceResumen) => v === "trimestre" ? `${hastaMes(b)} (provisional)` : VISTAS[v as keyof typeof VISTAS];
const TITULARES: Record<string, string> = {
  "Delitos registrados": "Infracciones penales registradas por la policía en cada comunidad",
  "Detenciones e investigados": "Detenciones e investigaciones policiales en cada comunidad",
  "Condenas": "Personas condenadas en cada comunidad, según el juzgado que condena",
};

function unidadBreve(ind: Indicador, medida: Medida) {
  if (medida === "tasa") return ind.tasa?.split(" · ")[0] ?? "";
  if (medida === "pct") return ind.pct?.replace(/^% /, "") ?? "";
  return ind.unidad.toLocaleLowerCase("es");
}

function leerHash(): Partial<Estado> {
  if (typeof window === "undefined") return {};
  const [vista, q] = window.location.hash.replace(/^#/, "").split("?");
  const p = new URLSearchParams(q || "");
  const e: Partial<Estado> = { vista: Object.hasOwn(VISTAS, vista) ? vista : "datos" };
  if (p.get("dato")) e.ind = p.get("dato")!;
  if (p.get("dim")) e.dim = p.get("dim")!;
  if (/^\d{4}$/.test(p.get("anio") ?? "")) e.anio = Number(p.get("anio"));
  e.desde = /^\d{4}$/.test(p.get("desde") ?? "") ? Number(p.get("desde")) : null;
  if (p.get("medida")) e.medida = p.get("medida") as Medida;
  const ter = p.get("ccaa");
  if (ter && [ESPANA, ...CCAA17, "18", "19"].includes(ter)) e.ter = ter;
  return e;
}


/** Fuente de una cifra. `breve`: sin fecha (cuando la fecha de descarga se da una vez para todo el bloque);
 *  `completa`: añade la fecha del fichero de la fuente. */
function FuenteDato({ ind, breve, completa }: { ind: Indicador; breve?: boolean; completa?: boolean }) {
  const tablas = ind.tabla.split(" − ");
  return <p className="fuente"><a href={ind.url}>{ind.universo} · tabla {tablas[0]}</a>
    {ind.url_2 && <> y <a href={ind.url_2}>tabla {tablas[1]}</a></>} · {ind.estado}
    {!breve && <> · descarga del {ind.fecha_captura.split("-").reverse().join("/")}</>}
    {completa && ind.fecha_fuente && <> · fichero de la fuente del {fechaPx(ind.fecha_fuente)}</>}</p>;
}

function FichaIndicador({ ind }: { ind: Indicador }) {
  return <section className="panel ficha-indicador">
    <h2>¿Qué mide este indicador?</h2>
    <dl><dt>Qué mide</dt><dd>{ind.ficha.mide}</dd>
      <dt>Qué no mide</dt><dd>{ind.ficha.limite}</dd></dl>
    <Plegable resumen="Definición oficial y cálculo"><dl>
      <dt>Definición oficial resumida</dt><dd>{ind.ficha.definicion} <a href={ind.ficha.url}>Consultar metodología de {ind.universo} (PDF)</a></dd>
      {ind.formula && <><dt>Cálculo propio</dt><dd>{ind.formula}</dd></>}
      {ind.tasa && <><dt>Tasa</dt><dd>{ind.tasa}</dd></>}
    </dl></Plegable>
    <FuenteDato ind={ind} completa />
  </section>;
}

type Resumen = Record<string, Record<string, Record<string, [number | null, number | null, number | null]>>>;

// «Tu comunidad», como en sanidad-ccaa: cabecera con frase resumen y mapa para elegir; por tema, una fila por indicador
// con su cifra, la posición entre las comunidades comparables, la tira de las 17 y la evolución.
/** Medida de cada fila: la que permite comparar comunidades (tasa o %); si solo hay recuentos, el número. */
const medidaFicha = (i: Indicador): Medida => i.tasa ? "tasa" : i.pct ? "pct" : "valor";
const IDX: Record<Medida, number> = { valor: 0, tasa: 1, pct: 2 };
const ordinal = (n: number) => `${n}.ª`;
/** Posición contada desde el extremo más cercano (como en sanidad-ccaa): «la 3.ª más alta», «la 2.ª más baja». */
const posicionTxt = (pos: number, n: number) => pos === 1 ? `la cifra más alta de ${n}` : pos === n ? `la cifra más baja de ${n}`
  : pos <= (n + 1) / 2 ? `la ${ordinal(pos)} más alta de ${n}` : `la ${ordinal(n - pos + 1)} más baja de ${n}`;
const fmtEntero = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });
const fmtUno = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function FichaComunidad({ indice, ter, anio, anios, terNombre, onTer, onAnio }: { indice: Indice; ter: string; anio: number; anios: number[];
  terNombre: (c: string) => string; onTer: (t: string) => void; onAnio: (a: number) => void }) {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const [vs, setVs] = useState("");
  useEffect(() => {
    let vigente = true;
    fetch("/datos/resumen.json").then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    }).then((datos: Resumen) => { if (vigente) setResumen(datos); })
      .catch(() => { if (vigente) setFallo(true); });
    return () => { vigente = false; };
  }, [intento]);
  const nombre = terNombre(ter);
  const otra = vs && vs !== ter ? vs : "";
  const ciudades = ["18", "19"];
  const selector = <select id="f-ter" value={ter} onChange={(x) => onTer(x.target.value)}>
    <optgroup label="Comunidades autónomas">{CCAA17.map((c) => <option key={c} value={c}>{terNombre(c)}</option>)}</optgroup>
    <optgroup label="Ciudades autónomas">{ciudades.map((c) => <option key={c} value={c}>{terNombre(c)}</option>)}</optgroup>
    <optgroup label="Conjunto"><option value={ESPANA}>{terNombre(ESPANA)}</option></optgroup></select>;

  if (fallo) return <p role="alert">No se pudo cargar el resumen. <button className="boton" onClick={() => {
    setFallo(false); setIntento(intento + 1);
  }}>Reintentar</button></p>;
  if (!resumen) return <p role="status">Cargando los indicadores de {nombre}…</p>;

  const inds = indice.indicadores.filter((i) => i.id !== "det_pais");
  const dato = (i: Indicador, t: string, a: number) => {
    const f = resumen[i.id]?.[t]?.[String(a)]; const m = medidaFicha(i);
    if (!f) return null;
    if (m === "tasa" && calidad(f[0]) === "oculta") return null;
    return f[IDX[m]];
  };
  const inc = (i: Indicador, t: string, a: number) => coberturaIncompleta(indice.rupturas, i.tablas_rupturas, i.universo, t, i.dimension.defecto, a);
  const rupt = (i: Indicador, t: string, a1: number, a2: number) => rupturasEntre(indice.rupturas, i.tablas_rupturas, i.universo, t, i.dimension.defecto, a1, a2);
  // Comunidades con las que se compara: las 17 con dato y cobertura completa ese año (Ceuta y Melilla, aparte).
  const comparables = (i: Indicador) => CCAA17.filter((t) => dato(i, t, anio) != null && !inc(i, t, anio).length);
  const posicion = (i: Indicador, t: string) => {
    const cs = comparables(i);
    if (medidaFicha(i) === "valor" || i.sin_ranking || !cs.includes(t)) return null;
    const o = [...cs].sort((a, b) => dato(i, b, anio)! - dato(i, a, anio)!);
    return { pos: o.indexOf(t) + 1, n: o.length };
  };
  const frenteEspana = (i: Indicador, t: string) => {
    const m = medidaFicha(i), v = dato(i, t, anio), e = dato(i, ESPANA, anio);
    if (t === ESPANA || m === "valor" || v == null || e == null || inc(i, t, anio).length) return "";
    if (m === "pct") { const d = v - e; return `${d >= 0 ? "+" : "−"}${fmtUno.format(Math.abs(d))} puntos frente a España`; }
    const d = (v / e - 1) * 100; return Math.round(d) === 0 ? "igual que España" : `${d >= 0 ? "+" : "−"}${fmtEntero.format(Math.abs(d))} % frente a España`;
  };

  // Frase de cabecera con los dos datos que se comparan por habitante: infracciones registradas y personas condenadas.
  const frase = (id: string, que: string) => {
    const i = inds.find((x) => x.id === id); if (!i) return null;
    const v = dato(i, ter, anio); if (v == null) return null;
    const p = posicion(i, ter), e = dato(i, ESPANA, anio);
    const donde = ter === ESPANA ? "" : p ? `, ${posicionTxt(p.pos, p.n)} comunidades` : inc(i, ter, anio).length ? " (ese año no es comparable con otras comunidades)" : ciudades.includes(ter) ? " (ciudad autónoma: aparte de las 17)" : "";
    return <>{que} <strong>{formato(v, medidaFicha(i))} {unidadBreve(i, medidaFicha(i))}</strong>{donde}{ter !== ESPANA && e != null ? ` (España: ${formato(e, medidaFicha(i))})` : ""}. </>;
  };

  const sel = (t: string) => t === ter ? "var(--accent)" : t === otra ? "var(--s2)" : "var(--grey-line)";
  const temas = [...new Set(inds.map((i) => i.tema))];
  return <div className="ficha">
    <div className="ficha-cab">
      <div>
        <label htmlFor="f-ter" className="ayuda">Elige una comunidad o ciudad autónoma</label><br />{selector}
        <h1>{nombre}</h1>
        <p className="resumen">En {anio}. {frase("hechos", "Infracciones penales registradas por la policía:")}{frase("condenados", "Personas adultas condenadas por juzgados de su territorio:")}</p>
        <div className="ficha-controles">
          <label>Año<select value={anio} onChange={(x) => onAnio(Number(x.target.value))}>
            {[...anios].reverse().map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
          <label>Comparar con<select value={otra} onChange={(x) => setVs(x.target.value)}>
            <option value="">Nadie</option>
            {[...CCAA17, ...ciudades].filter((c) => c !== ter).map((c) => <option key={c} value={c}>{terNombre(c)}</option>)}</select></label>
          <span className="leyenda-vs"><span><i style={{ background: "var(--accent)" }} />{nombre}</span>
            {otra && <span><i style={{ background: "var(--s2)" }} />{terNombre(otra)}</span>}</span>
        </div>
      </div>
      <div className="ficha-mapa"><p className="ayuda">También puedes elegir en el mapa</p>
        <Silueta titulo="Elegir comunidad" sel={ter} onSel={onTer} relleno={sel} texto={terNombre} /></div>
    </div>

    {temas.map((tema) => {
      const deTema = inds.filter((i) => i.tema === tema);
      // Avisos graves de este territorio y año (cambio no comparable o cobertura incompleta), una vez por bloque.
      const avisos = [...new Map(deTema.flatMap((i) => [...rupt(i, ter, anio - 1, anio).filter((r) => r.comparable_con_anteriores === false), ...inc(i, ter, anio)])
        .map((r) => [r.id, r])).values()];
      return <section className="bloque" key={tema}>
        <h2>{tema}</h2>
        <p className="sub">{tema === "Detenciones e investigados"
          ? "Actuaciones policiales, no personas distintas, y no son condenas. El total y los menores solo se publican como recuentos: no se ordenan entre comunidades."
          : tema === "Condenas" ? "Personas con sentencia firme inscrita ese año, por la comunidad del juzgado que condena (no la de residencia)."
          : "Hechos conocidos por la policía, en la comunidad donde se registran (incluye población de paso)."}
          {" "}Cada punto gris es otra comunidad; la raya, el dato de España. A la derecha, la evolución con el año elegido marcado.</p>
        <div className="filas">{deTema.map((i) => <FilaFicha key={i.id} {...{ i, ter, otra, anio, dato, inc, rupt, posicion, frenteEspana, comparables, terNombre, anios }} />)}</div>
        {avisos.length > 0 && <Plegable resumen={`Avisos de ${nombre} en ${anio} (${avisos.length})`}>
          <ul>{avisos.map((r) => <li key={r.id}><strong>{periodoRuptura(r)}:</strong> {textoRuptura(r)}</li>)}</ul></Plegable>}
      </section>;
    })}
    <p className="nota">Datos descargados el {indice.actualizado.split("-").reverse().join("/")}. Pulsa el nombre de un indicador para ver el mapa, la comparación y la tabla completa.</p>
  </div>;
}

function FilaFicha({ i, ter, otra, anio, dato, inc, rupt, posicion, frenteEspana, comparables, terNombre, anios }: {
  i: Indicador; ter: string; otra: string; anio: number; anios: number[]; terNombre: (c: string) => string;
  dato: (i: Indicador, t: string, a: number) => number | null; inc: (i: Indicador, t: string, a: number) => Ruptura[];
  rupt: (i: Indicador, t: string, a1: number, a2: number) => Ruptura[];
  posicion: (i: Indicador, t: string) => { pos: number; n: number } | null; frenteEspana: (i: Indicador, t: string) => string;
  comparables: (i: Indicador) => string[] }) {
  const m = medidaFicha(i), v = dato(i, ter, anio), e = dato(i, ESPANA, anio), p = posicion(i, ter);
  const incompleta = ter !== ESPANA && inc(i, ter, anio).length > 0;
  const q = new URLSearchParams({ dato: i.id, dim: i.dimension.defecto, anio: String(anio), medida: m, ccaa: ter });
  const posTxt = v == null ? `Sin dato para ${anio}` : ter === ESPANA ? "Total oficial de España"
    : p ? posicionTxt(p.pos, p.n) : incompleta ? `Sin puesto: en ${anio} no es comparable con otras comunidades`
    : ["18", "19"].includes(ter) ? "Ciudad autónoma: aparte de las 17" : m === "valor" ? "Solo recuentos: sin puesto" : "";
  const ant = v != null && anio > i.periodos[0] ? dato(i, ter, anio - 1) : null;
  const cambio = v == null || anio <= i.periodos[0] ? null : m === "pct"
    ? (rupt(i, ter, anio - 1, anio).some((r) => r.comparable_con_anteriores === false) || ant == null ? null : v - ant)
    : variacion(ant, v, rupt(i, ter, anio - 1, anio)).valor;
  const noComparableAnt = v != null && anio > i.periodos[0] && rupt(i, ter, anio - 1, anio).some((r) => r.comparable_con_anteriores === false);

  // Tira: las comunidades comparables en gris, España como raya, la elegida en azul (hueca si no es comparable).
  const W = 300, H = 34, P = 8;
  const cs = comparables(i);
  const tira = m !== "valor" && !i.sin_ranking && cs.length > 1 ? (() => {
    const vals = [...cs.map((t) => dato(i, t, anio)!), ...(e != null ? [e] : []), ...(v != null ? [v] : [])];
    const min = Math.min(...vals), max = Math.max(...vals);
    const x = (val: number) => P + ((val - min) / (max - min || 1)) * (W - 2 * P);
    const vo = otra ? dato(i, otra, anio) : null;
    return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${i.nombre}: ${terNombre(ter)} entre las comunidades`}>
      <line x1={P} x2={W - P} y1={15} y2={15} stroke="var(--line)" strokeWidth={2} />
      {cs.filter((t) => t !== ter && t !== otra).map((t) => <circle key={t} cx={x(dato(i, t, anio)!)} cy={15} r={4.5} fill="var(--grey-line)"><title>{terNombre(t)}: {formato(dato(i, t, anio), m)}</title></circle>)}
      {e != null && <line x1={x(e)} x2={x(e)} y1={4} y2={26} stroke="var(--fg)" strokeWidth={1.5}><title>España: {formato(e, m)}</title></line>}
      {vo != null && <circle cx={x(vo)} cy={15} r={6} fill="var(--s2)" stroke="var(--surface)" strokeWidth={2}><title>{terNombre(otra)}: {formato(vo, m)}</title></circle>}
      {v != null && ter !== ESPANA && <circle cx={x(v)} cy={15} r={7} fill={p ? "var(--accent)" : "var(--surface)"} stroke={p ? "var(--surface)" : "var(--accent)"} strokeWidth={2.5}><title>{terNombre(ter)}: {formato(v, m)}</title></circle>}
      <text x={P} y={H} fontSize={9} fill="var(--muted)">menos</text><text x={W - P} y={H} fontSize={9} fill="var(--muted)" textAnchor="end">más</text>
    </svg>;
  })() : <p className="sin-tira">{i.sin_ranking ? "Sin comparación entre comunidades." : m === "valor" ? "Solo recuentos (sin tasa por habitante): no se compara entre comunidades." : "Sin datos de otras comunidades."}</p>;

  // Evolución: la línea se corta donde la serie no es comparable (ruptura) o falta el dato.
  const sw = 120, sh = 34;
  const serie = (t: string) => anios.map((a) => ({ a, v: dato(i, t, a) }));
  const s1 = serie(ter), s2 = otra ? serie(otra) : [];
  const todos = [...s1, ...s2].map((d) => d.v).filter((x): x is number => x != null);
  const smin = Math.min(...todos), smax = Math.max(...todos);
  const sx = (a: number) => 2 + ((a - anios[0]) / Math.max(1, anios.length - 1)) * (sw - 8);
  const sy = (val: number) => 4 + (1 - (val - smin) / (smax - smin || 1)) * (sh - 8);
  const camino = (t: string, s: { a: number; v: number | null }[]) => s.map((d, k) => {
    if (d.v == null) return "";
    const prev = s[k - 1];
    const sigue = prev && prev.v != null && !rupt(i, t, d.a - 1, d.a).some((r) => r.comparable_con_anteriores === false);
    return `${sigue ? "L" : "M"}${sx(d.a).toFixed(1)},${sy(d.v).toFixed(1)}`;
  }).join("");
  const conDatos = s1.filter((d) => d.v != null);
  return <div className="ind">
    <div><div className="n"><a href={`#datos?${q}`}>{i.nombre}</a></div><div className="pos">{posTxt}</div></div>
    <div><div className={"val" + (incompleta ? " atenuada" : "")}>{formato(v, m)}</div>
      <div className="delta" title={m === "pct" ? i.pct : undefined}>{v != null && (m === "pct" ? "del total de su territorio" : unidadBreve(i, m))}</div>
      {frenteEspana(i, ter) && <div className="delta">{frenteEspana(i, ter)}</div>}
      {otra && <div className="vs">{terNombre(otra)}: {formato(dato(i, otra, anio), m)}</div>}</div>
    <div className="strip">{tira}</div>
    <div className="spark">{conDatos.length > 1 ? <>
      <svg viewBox={`0 0 ${sw} ${sh}`} role="img" aria-label={`Evolución ${anios[0]}–${anios[anios.length - 1]}`}>
        {otra && <path d={camino(otra, s2)} fill="none" stroke="var(--s2)" strokeWidth={1.5} />}
        <path d={camino(ter, s1)} fill="none" stroke="var(--accent)" strokeWidth={1.8} />
        <line x1={sx(anio)} x2={sx(anio)} y1={2} y2={sh} stroke="var(--muted)" strokeDasharray="2 2" />
        {v != null && <circle cx={sx(anio)} cy={sy(v)} r={3.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.5} />}
      </svg>
      <div className="pos">{conDatos[0].a}–{conDatos[conDatos.length - 1].a}</div>
      {cambio != null ? <div className="pos">{m === "pct" ? `${cambio >= 0 ? "+" : "−"}${fmtUno.format(Math.abs(cambio))} puntos` : formatoVar(cambio)} frente a {anio - 1}</div>
        : noComparableAnt ? <div className="pos">No comparable con {anio - 1}</div> : null}</> : <div className="pos">Sin serie</div>}</div>
  </div>;
}

export function App() {
  const [indice, setIndice] = useState<Indice | null>(null);
  const [series, setSeries] = useState<Record<string, Series>>({});
  const [e, setE] = useState<Estado>({ vista: "datos", ind: "hechos", dim: "T", anio: 2025, medida: "tasa", ter: "13", desde: null });
  const [detalle, setDetalle] = useState("Comparación");

  useEffect(() => {
    fetch("/datos/indice.json").then((r) => r.json()).then((ix: Indice) => {
      setIndice(ix);
      const h = leerHash();
      setE((s) => ({ ...s, ...h }));
    });
    const alCambiar = () => setE((s) => ({ ...s, ...leerHash() }));
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, []);

  const ind = indice?.indicadores.find((i) => i.id === e.ind) ?? indice?.indicadores[0];
  useEffect(() => {
    if (ind && !series[ind.id]) fetch(`/datos/${ind.id}.json`).then((r) => r.json()).then((s: Series) => setSeries((x) => ({ ...x, [ind.id]: s })));
  }, [ind, series]);

  // Estado coherente con el indicador (filtros incompatibles se corrigen, no se inventan)
  const medidas: Medida[] = ind ? (["valor", ...(ind.tasa ? ["tasa"] : []), ...(ind.pct ? ["pct"] : [])] as Medida[]) : ["valor"];
  const medida: Medida = medidas.includes(e.medida) ? e.medida : medidas.includes("tasa") ? "tasa" : medidas.includes("pct") ? "pct" : "valor";
  const dim = ind?.dimension.valores.some((v) => v.cod === e.dim) ? e.dim : ind?.dimension.defecto ?? "T";
  const ficha = e.vista === "comunidad";
  const periodos = indice?.indicadores.flatMap((i) => i.periodos) ?? [];
  const primerAnio = ficha ? Math.min(...periodos) : ind?.periodos[0];
  const ultimoAnio = ficha ? Math.max(...periodos) : ind?.periodos[1];
  const anio = ind ? Math.min(Math.max(e.anio, primerAnio!), ultimoAnio!) : e.anio;
  // Comparar años: solo en «Datos», y con un año inicial anterior al final dentro de la serie.
  const desde = !ficha && ind && e.desde != null && anio > ind.periodos[0] ? Math.min(Math.max(e.desde, ind.periodos[0]), anio - 1) : null;

  useEffect(() => {
    if (!ind) return;
    const q = new URLSearchParams({ dato: ind.id, dim, anio: String(anio), medida, ccaa: e.ter, ...(desde != null ? { desde: String(desde) } : {}) });
    const h = `#${e.vista}?${q}`;
    if (window.location.hash !== h) history.replaceState(null, "", h);
  }, [ind, dim, anio, medida, e.ter, e.vista, desde]);

  if (!indice || !ind) return <main className="cargando">Cargando datos oficiales…</main>;
  const s = series[ind.id]?.[dim];
  const terNombre = (c: string) => indice.territorios.find((t) => t.cod === c)?.nombre ?? c;
  const idx = { valor: 0, tasa: 1, pct: 2 }[medida];
  const n = (ter: string, a: number) => s?.[ter]?.[String(a)]?.[0] ?? null;
  const val = (ter: string, a: number) => medida === "tasa" && calidad(n(ter, a)) === "oculta" ? null : s?.[ter]?.[String(a)]?.[idx] ?? null;
  const set = (p: Partial<Estado>) => setE((x) => ({ ...x, ...p }));
  const dimEtiqueta = ind.dimension.valores.find((v) => v.cod === dim)?.etiqueta ?? dim;
  const rup = (ter: string, a1: number, a2: number) => rupturasEntre(indice.rupturas, ind.tablas_rupturas, ind.universo, ter, dim, a1, a2);
  // Territorios cuyo dato de ese año no se puede comparar con el de otras comunidades (les falta un cuerpo policial).
  const notasTer = (ter: string) => coberturaIncompleta(indice.rupturas, ind.tablas_rupturas, ind.universo, ter, dim, anio);
  const anios: number[] = []; for (let a = ind.periodos[0]; a <= ind.periodos[1]; a++) anios.push(a);
  const temas = [...new Set(indice.indicadores.map((i) => i.tema))];
  const medidaTxt = { valor: ind.unidad, tasa: ind.tasa ?? "", pct: ind.pct ?? "" }[medida];
  const enlace = (vista: string) => `#${vista}?${new URLSearchParams({ dato: ind.id, dim, anio: String(anio), medida, ccaa: e.ter })}`;
  const onTer = (ter: string) => set({ ter });
  // Año con el que se compara: el anterior o, en «Comparar años», el inicial elegido.
  const base = desde ?? anio - 1;
  // Cambio de un territorio entre `desde` y `anio` en la medida elegida. Sin cálculo si cruza una ruptura no comparable
  // o si el recuento de alguno de los dos años es menor que 5 (misma regla que la tasa).
  const cambio = (t: string): Cambio => {
    if (desde == null) return { valor: null, motivo: null, avisos: [] };
    const q = [n(t, desde), n(t, anio)].map(calidad);
    const c = cambioEntre(val(t, desde), val(t, anio), medida, rup(t, desde, anio));
    if (c.valor != null && q.includes("oculta")) return { ...c, valor: null, motivo: "Recuento pequeño (menos de 5)" };
    return { ...c, pequeno: q.includes("aviso") };
  };
  // En la comparación de cambios, un territorio sin cobertura completa en cualquiera de los dos años no se compara con los demás.
  const incCambio = (t: string) => desde == null ? [] : [...new Map([desde, anio].flatMap((a) =>
    coberturaIncompleta(indice.rupturas, ind.tablas_rupturas, ind.universo, t, dim, a)).map((r) => [r.id, r])).values()];
  const comparar = () => {
    const hasta = anio > ind.periodos[0] ? anio : ind.periodos[1];
    // Por defecto, el primer año comparable para España con el final elegido; si no hay, el anterior.
    const d = primerAnioComparable(indice.rupturas, ind.tablas_rupturas, ind.universo, ESPANA, dim, ind.periodos[0], hasta) ?? hasta - 1;
    set({ desde: d, anio: hasta });
  };
  const tarjetas = <><Tarjetas {...{ ind, anio, base, val, n, rup, medida, dimEtiqueta, terNombre, ter: e.ter, notasTer, onTer }} />
    <Lectura {...{ ind, anio, base, val, n, rup, medida, dimEtiqueta, terNombre, ter: e.ter, notasTer }} /></>;
  const evolucion = <Evolucion {...{ ind, anios, val, medida, terNombre, ter: e.ter, ruptAll: indice.rupturas, dim, dimEtiqueta, tramo: [desde ?? anio, anio] as [number, number] }} />;
  const cambioProps = desde == null ? null : { desde, cambio, inc: incCambio };

  return (
    <div className="app">
      <header className="cabecera">
        <div className="marca">Criminalidad por comunidades
          <small>Datos oficiales del Ministerio del Interior y del INE</small>
        </div>
        <nav className="pestanas" aria-label="Secciones">
          {Object.entries(VISTAS).map(([v, t]) => (
            <a key={v} href={enlace(v)} aria-current={e.vista === v ? "page" : undefined}>{vistaNombre(v, indice.balance) ?? t}</a>))}
        </nav>
      </header>

      {ficha && <main><FichaComunidad {...{ indice, ter: e.ter, anio, terNombre, onTer, onAnio: (a: number) => set({ anio: a }),
        anios: Array.from({ length: ultimoAnio! - primerAnio! + 1 }, (_, k) => primerAnio! + k) }} /></main>}
      {e.vista === "datos" && (
        <main>
          <div className="intro">
            <h1>{TITULARES[ind.tema] ?? ind.nombre}</h1>
          </div>
          <div className="selector">
            <div className="segmentos temas" role="group" aria-label="Tema">
              {temas.map((tema) => <button key={tema} aria-pressed={ind.tema === tema}
                onClick={() => { if (ind.tema !== tema) set({ ind: indice.indicadores.find((i) => i.tema === tema)!.id }); }}>{tema}</button>)}
            </div>
            <div className="indicadores" role="group" aria-label="Indicador">
              {indice.indicadores.filter((i) => i.tema === ind.tema).map((i) => <button key={i.id} title={i.nombre}
                aria-pressed={i.id === ind.id} onClick={() => set({ ind: i.id })}>{CORTOS[i.id] ?? i.nombre}</button>)}
            </div>
          </div>
          <section className="controles">
            <label>{ind.dimension.nombre}
              <select value={dim} onChange={(x) => set({ dim: x.target.value })}>
                {ind.dimension.valores.map((v) => <option key={v.cod} value={v.cod}>{"  ".repeat(v.nivel)}{v.etiqueta}</option>)}
              </select>
            </label>
            {(desde == null ? <label>Año
              <select value={anio} onChange={(x) => set({ anio: Number(x.target.value) })}>
                {[...anios].reverse().map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </label> : <>
              <label>Desde<select value={desde} onChange={(x) => set({ desde: Number(x.target.value) })}>
                {anios.filter((a) => a < anio).reverse().map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
              <label>Hasta<select value={anio} onChange={(x) => set({ anio: Number(x.target.value) })}>
                {anios.filter((a) => a > desde).reverse().map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
            </>)}
            {anios.length > 1 && <div className="segmentos" role="group" aria-label="Qué se muestra">
              <button aria-pressed={desde == null} onClick={() => set({ desde: null })}>Un año</button>
              <button aria-pressed={desde != null} onClick={() => { if (desde == null) comparar(); }}
                title="El mapa, la comparación y la tabla muestran el cambio entre dos años">Comparar años</button>
            </div>}
            <div className="segmentos" role="group" aria-label="Medida">
              {medidas.map((m) => (<button key={m} aria-pressed={medida === m} onClick={() => set({ medida: m })}>
                {m === "valor" ? "Número" : m === "tasa" ? "Por 1.000 hab." : "% del total"}</button>))}
            </div>
          </section>

          <div className="universo"><strong>{ind.universo === "INE" ? "Condenas (INE)" : "Registro policial (Interior)"}</strong> · {medidaTxt.split(" · ")[0]}.
            {ind.calculo_propio && <span className="etiqueta-propia"> Cálculo propio.</span>}
            {(medidaTxt.includes(" · ") || ind.lugar || ind.calculo_propio) && <details className="mini"><summary>Detalles</summary>
              {medidaTxt.split(" · ").slice(1).join(" · ")}{medidaTxt.includes(" · ") ? ". " : ""}{ind.lugar} {ind.calculo_propio && ind.formula}</details>}</div>

          {anio < ind.periodos[0] || anio > ind.periodos[1] ? <p>Sin dato para {anio}. Serie disponible de {ind.periodos[0]} a {ind.periodos[1]}.</p> : !s ? <p className="cargando">Cargando…</p> : (<>
            {<>
              <div className="rejilla">
                {cambioProps ? <MapaCambio {...{ ind, anio, medida, terNombre, onSel: onTer, sel: e.ter, dimEtiqueta, ...cambioProps }} />
                  : <Mapa {...{ ind, anio, val, medida, terNombre, onSel: onTer, sel: e.ter, dimEtiqueta, notasTer, medidas, ir: set, onComparar: comparar }} />}
                <div className="resumen-territorial">{tarjetas}<a href={enlace("comunidad")}>Ver todos los datos de {terNombre(e.ter)} →</a></div>
              </div>
              <div className="panel detalle">
                <div className="segmentos" role="group" aria-label="Vista de detalle">
                  {["Comparación", "Evolución", "Tabla"].map((vista) => <button key={vista} aria-pressed={detalle === vista}
                    onClick={() => setDetalle(vista)}>{vista}</button>)}
                </div>
                {detalle === "Comparación" && (cambioProps ? <RankingCambio {...{ ind, anio, medida, terNombre, sel: e.ter, onSel: onTer, dimEtiqueta, ...cambioProps }} />
                  : <Ranking {...{ ind, anio, val, n, medida, terNombre, sel: e.ter, onSel: onTer, notasTer, medidas, dimEtiqueta }} />)}
                {detalle === "Evolución" && evolucion}
                {detalle === "Tabla" && <Tabla {...{ ind, anio, base, s, rup, terNombre, dimEtiqueta, medidas }} />}
              </div>
            </>}
          </>)}

          {ind.id === "condenados" && <AjusteEdadSexo rupturas={indice.rupturas} />}
          <FichaIndicador ind={ind} />
          <section className="avisos">
            <Plegable resumen={`Avisos de este dato (${ind.avisos.length + notasTer(e.ter).length})`} abierto={notasTer(e.ter).length > 0}>
              <ul>{ind.avisos.map((a, i) => <li key={i}>{a}</li>)}
                {notasTer(e.ter).map((r) => <li key={r.id}><strong>{terNombre(e.ter)}, {anio}:</strong> {textoRuptura(r)}</li>)}</ul>
            </Plegable>
            {ind.nota_fuente && <Plegable resumen="Nota literal de la fuente"><p className="literal">{ind.nota_fuente}</p></Plegable>}
          </section>
        </main>
      )}
      {e.vista === "trimestre" && <BalanceVista {...{ indice, ter: e.ter, onTer: (t: string) => set({ ter: t }) }} />}
      {e.vista === "metodo" && <Metodo indice={indice} />}
      <footer className="pie">Web neutral con datos oficiales. Describe; no atribuye causas.<br />
        {(() => {
          // Cuándo publicó cada fuente lo que se muestra (fecha más reciente de sus ficheros o tablas).
          const ult = (u: string) => indice.indicadores.filter((i) => i.universo === u).map((i) => i.fecha_fuente ?? "").sort().pop();
          const anio = (u: string) => Math.max(...indice.indicadores.filter((i) => i.universo === u).map((i) => i.periodos[1]));
          const fi = ult("Interior"), fn = ult("INE"), fb = indice.balance.fecha_fichero_fuente;
          return <>Datos anuales: Interior ({anio("Interior")}){fi && <>, último fichero de la fuente del {fechaPx(fi)}</>}; INE ({anio("INE")}){fn && <>, tablas actualizadas el {fechaPx(fn)}</>}.
            {fb && <> Balance provisional ({indice.balance.meses} {indice.balance.anio}): {fechaPx(fb)}.</>} Ambas fuentes publican los datos anuales una vez al año.
            Descargados el {indice.actualizado.split("-").reverse().join("/")}.</>;
        })()}</footer>
    </div>
  );
}

type P = { ind: Indicador; anio: number; val: (t: string, a: number) => number | null; n: (t: string, a: number) => number | null;
  medida: Medida; terNombre: (c: string) => string };

/** Frase de lectura del dato elegido, construida solo con las cifras mostradas (sin causas ni valoraciones). */
function Lectura({ ind, anio, base, val, n, rup, medida, dimEtiqueta, terNombre, ter, notasTer }: P & { base: number;
  rup: (t: string, a: number, b: number) => Ruptura[]; dimEtiqueta: string; ter: string; notasTer: (t: string) => Ruptura[] }) {
  const v = val(ter, anio), ve = val(ESPANA, anio);
  if (v == null) return null;
  const nombre = terNombre(ter);
  const cifra = (x: number | null) => medida === "valor" ? `${formato(x, "valor")} ${unidadBreve(ind, medida)}`
    : medida === "tasa" ? `${formato(x, "tasa")} ${ind.nombre.toLocaleLowerCase("es")} ${unidadBreve(ind, medida)}` : `el ${formato(x, "pct")} ${unidadBreve(ind, medida)}`;
  const variacionTxt = (() => {
    if (base < ind.periodos[0]) return "";
    const x = variacion(val(ter, base), v, rup(ter, base, anio));
    if (x.valor == null) return x.motivo?.startsWith("No comparable") ? ` No se compara con ${base}: la fuente cambió su cobertura entre ambos años.` : "";
    if (medida === "pct") {
      const d = v - val(ter, base)!;
      return ` Respecto a ${base}, ${Math.abs(d) < 0.05 ? "se mantiene" : `${d > 0 ? "sube" : "baja"} ${formato(Math.abs(d), "pct").replace(" %", "")} puntos`}.`;
    }
    const r = Math.round(x.valor * 10) / 10;
    return ` Respecto a ${base}, ${r === 0 ? "se mantiene" : `${r > 0 ? "sube" : "baja"} un ${formatoVar(Math.abs(r)).replace("+", "")}`}.`;
  })();
  const comparaEspana = ter !== ESPANA && ve != null && medida !== "valor" && !notasTer(ter).length
    ? ` En el conjunto de España: ${medida === "pct" ? formato(ve, "pct") : formato(ve, "tasa")}.` : "";
  const incompleta = ter !== ESPANA && notasTer(ter).length ? ` Ese año su dato no es comparable con el de otras comunidades.` : "";
  const pequeno = calidad(n(ter, anio)) !== "ok" ? " Recuento pequeño: la cifra puede variar mucho de un año a otro." : "";
  return (<p className="lectura"><strong>Cómo se lee:</strong> {nombre}, {anio}: {cifra(v)}
    {dimEtiqueta && !/^total/i.test(dimEtiqueta) ? ` (${dimEtiqueta.toLocaleLowerCase("es")})` : ""}.{comparaEspana}{variacionTxt}{incompleta}{pequeno}</p>);
}

function Tarjetas({ ind, anio, base, val, n, rup, medida, dimEtiqueta, terNombre, ter, notasTer, onTer }: P & { base: number;
  rup: (t: string, a: number, b: number) => Ruptura[]; dimEtiqueta: string; ter: string;
  notasTer: (t: string) => Ruptura[]; onTer: (t: string) => void;
}) {
  const tarjeta = (t: string, seleccionada: boolean) => {
    const v = variacion(val(t, base), val(t, anio), rup(t, base, anio));
    const q = calidad(n(t, anio));
    return (
      <div className={seleccionada ? "tarjeta elegida" : "tarjeta"}>
        {seleccionada ? <label className="territorio"><span>Territorio seleccionado</span>
          <select value={t} onChange={(x) => onTer(x.target.value)}>
            {[ESPANA, ...CCAA17, "18", "19"].map((cod) => <option key={cod} value={cod}>{terNombre(cod)}</option>)}
          </select></label> : <div className="t-ter">Referencia nacional · España</div>}
        <div className="cifra"><strong className={"t-valor" + (t !== ESPANA && notasTer(t).length ? " atenuada" : "")}>{formato(val(t, anio), medida)}</strong>
          <span>{unidadBreve(ind, medida)}</span></div>
        <div className="t-dim">{dimEtiqueta} · {anio}</div>
        <FuenteDato ind={ind} />
        <div className="t-var">{t !== ESPANA && val(ESPANA, anio) != null && CCAA17.every((c) => val(c, anio) == null)
          ? <span className="no-comp">Este dato solo existe para el conjunto de España.</span>
          : base >= ind.periodos[0] ? (v.valor != null ? <>Respecto a {base}: <strong>{medida === "pct" ? `${(val(t, anio)! - val(t, base)! >= 0 ? "+" : "−")}${Math.abs(val(t, anio)! - val(t, base)!).toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} puntos` : formatoVar(v.valor)}</strong></> : <span className="no-comp">{v.motivo}</span>) : null}</div>
        {/* Un aviso por título: varias rupturas del mismo año (p. ej., dos en 2020) van juntas. */}
        {[...[...new Map([...v.avisos, ...notasTer(t)].map((r) => [r.id, r])).values()].reduce((g, r) => {
          const entre = notasTer(t).includes(r), tiempo = v.avisos.includes(r);
          const que = t === ESPANA && entre ? `El total de España de ${anio} no incluye esa parte`
            : entre && tiempo ? `No comparable con ${base} ni con otras comunidades` : entre ? `No comparable con otras comunidades en ${anio}`
            : r.comparable_con_anteriores === false ? `Qué cambió en ${periodoRuptura(r)}` : `Comparar con cautela: cambio en ${periodoRuptura(r)}`;
          return g.set(que, [...(g.get(que) ?? []), r]);
        }, new Map<string, Ruptura[]>())].map(([que, rs]) => <details className="t-aviso" key={que}><summary>⚠ {que}</summary>
          {rs.length === 1 ? textoRuptura(rs[0]) : <ul>{rs.map((r) => <li key={r.id}>{textoRuptura(r)}</li>)}</ul>}</details>)}
        {q === "aviso" && <div className="t-aviso">Recuento pequeño (menos de 20): la cifra puede variar mucho de un año a otro.</div>}
        {q === "oculta" && medida === "tasa" && <div className="t-aviso">Tasa omitida por recuento inferior a 5.</div>}
      </div>);
  };
  return <section className="tarjetas" aria-label="Resumen territorial">{tarjeta(ter, true)}{ter !== ESPANA && tarjeta(ESPANA, false)}</section>;
}

// Texto que se enseña de una ruptura: el literal de la fuente; si es un salto observado, también la cifra que lo muestra.
const textoRuptura = (r: Ruptura) => r.origen === "observado" && r.efecto_observado ? `${r.texto_fuente} ${r.efecto_observado}` : r.texto_fuente;
const periodoRuptura = (r: Ruptura) => r.hasta != null && r.hasta !== r.desde ? `${r.desde}–${r.hasta}` : String(r.desde);

const POR_MAPA: Record<string, string> = { ES: "00", AN: "01", AR: "02", AS: "03", IB: "04", CN: "05", CB: "06", CL: "07", CM: "08", CT: "09", VC: "10", EX: "11", GA: "12", MD: "13", MC: "14", NC: "15", PV: "16", RI: "17", CE: "18", ML: "19" };

/** Silueta de las comunidades: cada mapa decide el relleno y el texto de cada una. */
function Silueta({ titulo, relleno, texto, sel, onSel }: { titulo: string; relleno: (t: string) => string; texto: (t: string) => string;
  sel: string; onSel: (t: string) => void }) {
  return <svg viewBox={`0 0 ${mapa.w} ${mapa.h}`} role="group" aria-label={`Mapa de ${titulo}`} className="mapa">
    {mapa.regiones.map((r) => {
      const t = POR_MAPA[r.id]; if (!t) return <path key={r.id} d={r.d} fill="none" stroke="var(--line)" />;
      return (<path key={r.id} d={r.d} fill={relleno(t)} stroke={sel === t ? "var(--fg)" : "var(--surface)"} strokeWidth={sel === t ? 1.6 : 0.6}
        role="button" tabIndex={0} aria-pressed={sel === t} aria-label={texto(t)}
        onClick={() => onSel(t)} onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSel(t); }
        }}><title>{texto(t)}</title></path>);
    })}
    <defs><pattern id="rayado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="var(--surface-2)" /><line x1="0" y1="0" x2="0" y2="6" stroke="var(--muted)" strokeWidth="1.6" /></pattern></defs>
  </svg>;
}

const NOMBRE_MEDIDA: Record<Medida, string> = { valor: "Número", tasa: "Por 1.000 hab.", pct: "% del total" };

/** Cuando un dato no tiene mapa, se dice por qué y qué alternativa lo tiene (si no, el hueco parece un error). */
function SinMapa({ titulo, dimEtiqueta, porque, children }: { titulo: string; dimEtiqueta: string; porque: React.ReactNode; children?: React.ReactNode }) {
  return <section className="panel mapa-vacio" aria-label={titulo}>
    <p className="sin-mapa-et">Este dato no tiene mapa</p>
    <h2>{titulo}</h2><p className="sub">{dimEtiqueta}</p>
    <p className="porque">{porque}</p>
    {children && <div className="alternativas">{children}</div>}
    <p className="nota">Las cifras de cada comunidad están en la comparación y en la tabla, debajo.</p>
  </section>;
}

function Mapa({ ind, anio, val, medida, terNombre, onSel, sel, dimEtiqueta, notasTer, medidas, ir, onComparar }: Omit<P, "n"> & {
  onSel: (t: string) => void; sel: string; dimEtiqueta: string; notasTer: (t: string) => Ruptura[];
  medidas: Medida[]; ir: (p: Partial<Estado>) => void; onComparar: () => void }) {
  const titulo = [ind.nombre, medida === "tasa" ? unidadBreve(ind, medida) : medida === "pct" ? "(% del total)" : "", "·", anio].filter(Boolean).join(" ");
  const incompletas = CCAA17.filter((t) => notasTer(t).length);
  // Las comunidades con cobertura incompleta ese año no cuentan para los tramos (como Ceuta y Melilla).
  const vals = CCAA17.filter((t) => !incompletas.includes(t)).map((t) => val(t, anio)).filter((v): v is number => v != null).sort((a, b) => a - b);
  const otras = medidas.filter((m) => m !== "valor");
  const detenciones = ind.tema === "Detenciones e investigados";
  const botonComparar = ind.periodos[1] > ind.periodos[0] && <button className="boton" onClick={onComparar}>Ver en el mapa el cambio entre dos años</button>;
  if (ind.sin_ranking) return <SinMapa titulo={titulo} dimEtiqueta={dimEtiqueta}
    porque="Son recuentos por país de nacionalidad y no hay una población con la que dividirlos: incluyen a personas no residentes (turismo, población de paso). Un mapa de recuentos mostraría sobre todo el tamaño de cada comunidad.">
    <button className="boton" onClick={() => ir({ ind: "det_extranjeros", medida: "pct" })}>Ver el % de nacionalidad extranjera por comunidad</button>
  </SinMapa>;
  if (medida === "valor" && otras.length) return <SinMapa titulo={titulo} dimEtiqueta={dimEtiqueta}
    porque="El mapa no muestra recuentos: reflejarían sobre todo el tamaño de cada comunidad (las más pobladas saldrían siempre arriba). Para comparar comunidades hace falta una tasa o un porcentaje.">
    {otras.map((m) => <button key={m} className="boton" onClick={() => ir({ medida: m })}>Ver el mapa en «{NOMBRE_MEDIDA[m]}»</button>)}
  </SinMapa>;
  if (medida === "valor") return <SinMapa titulo={titulo} dimEtiqueta={dimEtiqueta}
    porque={detenciones ? <>Las detenciones e investigaciones solo se publican como recuentos, y un mapa de recuentos mostraría sobre todo el
      tamaño de cada comunidad. Tampoco calculamos una tasa por habitante: se cuentan actuaciones (una persona puede figurar varias veces)
      e incluyen a no residentes, así que dividir por la población residente daría una cifra engañosa.</>
      : "La fuente solo publica recuentos para este dato, y un mapa de recuentos mostraría sobre todo el tamaño de cada comunidad."}>
    {botonComparar}
  </SinMapa>;
  if (!vals.length) return <SinMapa titulo={titulo} dimEtiqueta={dimEtiqueta}
    porque={val(ESPANA, anio) != null ? "Este dato solo existe para el conjunto de España: la fuente no lo publica por comunidad."
      : "No hay valores por comunidad para esta selección."}>
    {medidas.length > 1 && medidas.filter((m) => m !== medida).map((m) => <button key={m} className="boton" onClick={() => ir({ medida: m })}>Probar con «{NOMBRE_MEDIDA[m]}»</button>)}
  </SinMapa>;
  const corte = (q: number) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))];
  const cortes = [0.2, 0.4, 0.6, 0.8].map(corte);
  const color = (v: number | null) => v == null ? "var(--surface-2)" : AZULES[cortes.filter((c) => v >= c).length];
  const aparte = (t: string) => t === "18" || t === "19";
  return (
    <section className="panel"><h2>{titulo}</h2>
      <p className="sub">{dimEtiqueta} · <a href={ind.url} target="_blank" rel="noreferrer">{ind.universo === "INE" ? "INE" : "Ministerio del Interior"}</a> · {ind.estado}</p>
      <Silueta titulo={titulo} sel={sel} onSel={onSel}
        relleno={(t) => aparte(t) ? "var(--surface-2)" : incompletas.includes(t) ? "url(#rayado)" : color(val(t, anio))}
        texto={(t) => `${terNombre(t)}: ${formato(val(t, anio), medida)}${aparte(t) ? " (aparte: no cuenta para los colores)" : incompletas.includes(t) ? " (no comparable con otras comunidades)" : ""}`} />
      <div className="leyenda">{AZULES.map((c, i) => <span key={c}><i style={{ background: c }} />{i === 0 ? `< ${formato(cortes[0], medida)}` : i === 4 ? `≥ ${formato(cortes[3], medida)}` : `${formato(cortes[i - 1], medida)}–${formato(cortes[i], medida)}`}</span>)}</div>
      <p className="nota">Colores: las 17 comunidades en cinco grupos de tamaño parecido, de menor a mayor. Ceuta y Melilla, aparte (gris).</p>
      {incompletas.length > 0 && <p className="nota"><i className="rayado" aria-hidden="true" /> Rayado: {incompletas.map(terNombre).join(", ")}. En {anio} su dato no
        es comparable con el de otras comunidades para esta selección (ver la comparación); no cuenta para los tramos.</p>}
    </section>);
}

/** Prefijo con la tipología o categoría elegida para los títulos de los gráficos (nada si es el total). */
const conDim = (dimEtiqueta: string, texto: string) => !dimEtiqueta || /^total/i.test(dimEtiqueta) ? texto
  : `${dimEtiqueta.trim()} · ${texto.charAt(0).toLocaleLowerCase("es")}${texto.slice(1)}`;

function Ranking({ ind, anio, val, n, medida, terNombre, sel, onSel, notasTer, medidas, dimEtiqueta }: P & { dimEtiqueta: string;
  sel: string; onSel: (t: string) => void; notasTer: (t: string) => Ruptura[]; medidas: Medida[] }) {
  const filas = [...CCAA17, "18", "19"].map((t) => ({ t, v: val(t, anio), inc: notasTer(t) }));
  const esp = val(ESPANA, anio);
  if (filas.every((f) => f.v == null)) {
    const otras = medidas.filter((m) => m !== medida).map((m) => m === "valor" ? "«Número»" : m === "tasa" ? "«Por 1.000 hab.»" : "«% del total»");
    return (<section className="panel"><h3>{conDim(dimEtiqueta, `Comparación entre comunidades · ${anio}`)}</h3>
      <p>{esp != null ? <>Este dato solo existe para el conjunto de España ({formato(esp, medida)}): la fuente no permite calcularlo por comunidad.</>
        : "Sin valores por comunidad para esta selección."}{otras.length > 0 && <> Para comparar comunidades, elige {otras.join(" o ")}.</>}</p></section>);
  }
  const incompletas = filas.filter((f) => f.inc.length);
  const notas = [...new Map(incompletas.flatMap((f) => f.inc).map((r) => [r.id, r])).values()];
  // Con recuentos no se ordena por tamaño: el orden reflejaría sobre todo la población (mismo criterio que el mapa).
  const alfabetico = ind.sin_ranking || medida === "valor";
  // Las de cobertura incompleta van al final: no tienen puesto entre las comparables.
  if (!alfabetico) filas.sort((a, b) => (Number(a.inc.length > 0) - Number(b.inc.length > 0)) || ((b.v ?? -1) - (a.v ?? -1)));
  else filas.sort((a, b) => terNombre(a.t).localeCompare(terNombre(b.t), "es"));
  const max = Math.max(...filas.map((f) => f.v ?? 0), esp ?? 0) || 1;
  return (
    <section className="panel"><h3>{conDim(dimEtiqueta, `${alfabetico ? "Por comunidad (orden alfabético, sin puestos)" : "Comparación entre comunidades"} · ${anio}`)}</h3>
      {medida === "valor" && !ind.sin_ranking && <p className="nota">Recuentos: dependen sobre todo del tamaño de cada comunidad. Para comparar, elige «Por 1.000 hab.» o «% del total» si el dato lo ofrece.</p>}
      <ol className="ranking">
        {filas.map(({ t, v, inc }) => (
          <li key={t} className={(sel === t ? "sel " : "") + (t === "18" || t === "19" ? "aparte " : "") + (inc.length ? "incompleta" : "")}><button aria-pressed={sel === t} onClick={() => onSel(t)}>
            <span className="r-nom">{terNombre(t)}{inc.length > 0 && <sup title="Cobertura incompleta"> *</sup>}</span>
            <span className="r-barra"><i style={{ width: `${((v ?? 0) / max) * 100}%` }} />{medida !== "valor" && esp != null && <b style={{ left: `${(esp / max) * 100}%` }} title={`España: ${formato(esp, medida)}`} />}</span>
            <span className="r-val">{medida === "tasa" && calidad(n(t, anio)) === "oculta" ? "—" : formato(v, medida)}</span>
          </button></li>))}
      </ol>
      {medida !== "valor" && <p className="nota">La raya vertical es el dato oficial de España ({formato(esp, medida)}), no la media de las comunidades.</p>}
      {notas.length > 0 && <p className="nota">* Barra rayada, sin puesto: en {anio} el dato de {incompletas.map((f) => terNombre(f.t)).join(", ")} no es comparable
        con el de otras comunidades para esta selección. {notas.map((r) => <span key={r.id}>{textoRuptura(r)} </span>)}</p>}
    </section>);
}

// Cambio entre dos años: dos tonos por signo (azul baja, naranja sube) y gris claro para «sin cambio». Ningún color
// significa «mejor» o «peor»: el sentido va escrito en la leyenda.
const BAJA = ["#2f63b8", "#a9c6f3"], SUBE = ["#f4b48f", "#c4511f"], CERO = "#e3e7ee";
type PropsCambio = { ind: Indicador; anio: number; desde: number; medida: Medida; terNombre: (c: string) => string;
  cambio: (t: string) => Cambio; inc: (t: string) => Ruptura[]; sel: string; onSel: (t: string) => void };
const queCambia = (ind: Indicador, medida: Medida) => medida === "pct" ? `del ${ind.pct?.replace(/^% /, "% ") ?? "% del total"}, en puntos`
  : medida === "tasa" ? `de la tasa (${unidadBreve(ind, medida)}), en %` : `del número de ${ind.unidad.toLocaleLowerCase("es")}, en %`;
const notaMedidaCambio = (medida: Medida) => medida === "valor"
  ? "El cambio en % del número sí se puede comparar entre comunidades de distinto tamaño, pero no descuenta lo que haya cambiado su población; la tasa por 1.000 habitantes sí lo hace."
  : medida === "pct" ? "Diferencia en puntos entre los dos porcentajes (p. ej., de 20 % a 25 % son +5 puntos)." : "";
// Territorios sin cambio calculable, agrupados por motivo (para decirlo una vez debajo del gráfico).
function SinCambio({ ters, cambio, terNombre, desde, anio }: { ters: string[]; cambio: (t: string) => Cambio; terNombre: (c: string) => string; desde: number; anio: number }) {
  const por = new Map<string, string[]>();
  for (const t of ters) { const c = cambio(t); if (c.valor == null && c.motivo) por.set(c.motivo, [...(por.get(c.motivo) ?? []), terNombre(t)]); }
  if (!por.size) return null;
  const rs = [...new Map(ters.flatMap((t) => cambio(t).valor == null ? cambio(t).avisos : []).map((r) => [r.id, r])).values()];
  return <p className="nota">Sin cambio {desde}–{anio}: {[...por].map(([m, ts]) => `${ts.join(", ")} (${m.replace(/^No comparable: /, "no comparable: ").replace(/^Sin dato$/, "sin dato en algún año").toLocaleLowerCase("es")})`).join("; ")}.
    {rs.length > 0 && <Plegable resumen="Por qué no se compara"><ul>{rs.map((r) => <li key={r.id}><strong>{periodoRuptura(r)}:</strong> {textoRuptura(r)}</li>)}</ul></Plegable>}</p>;
}

function MapaCambio({ ind, anio, desde, medida, terNombre, cambio, inc, sel, onSel, dimEtiqueta }: PropsCambio & { dimEtiqueta: string }) {
  const titulo = `${ind.nombre}: cambio ${queCambia(ind, medida)}, ${desde}–${anio}`;
  const incompletas = CCAA17.filter((t) => inc(t).length);
  const comps = CCAA17.filter((t) => !incompletas.includes(t)).map((t) => cambio(t).valor).filter((v): v is number => v != null);
  if (ind.sin_ranking || !comps.length) return <SinMapa titulo={titulo} dimEtiqueta={dimEtiqueta}
    porque={ind.sin_ranking ? "Son recuentos por país de nacionalidad: la fuente no los cruza con un dato comparable entre comunidades."
      : `Ninguna comunidad tiene un cambio comparable entre ${desde} y ${anio} para esta selección: entre esos años la fuente cambió su cobertura o faltan datos. Prueba con un año inicial más reciente.`}>
    {!ind.sin_ranking && <SinCambio {...{ ters: CCAA17, cambio, terNombre, desde, anio }} />}</SinMapa>;
  const u = umbralCambio(comps);
  const uTxt = formatoCambio(u, medida).replace("+", "");
  const color = (v: number | null) => v == null ? "var(--surface-2)" : Math.abs(v) < 0.05 ? CERO : v < 0 ? BAJA[v <= -u ? 0 : 1] : SUBE[v >= u ? 1 : 0];
  const aparte = (t: string) => t === "18" || t === "19";
  const esp = cambio(ESPANA);
  return (
    <section className="panel"><h2>{titulo}</h2>
      <p className="sub">{dimEtiqueta} · <a href={ind.url} target="_blank" rel="noreferrer">{ind.universo === "INE" ? "INE" : "Ministerio del Interior"}</a> · {ind.estado}
        {esp.valor != null && <> · España: {formatoCambio(esp.valor, medida)}</>}</p>
      <Silueta titulo={titulo} sel={sel} onSel={onSel}
        relleno={(t) => aparte(t) ? "var(--surface-2)" : incompletas.includes(t) ? "url(#rayado)" : color(cambio(t).valor)}
        texto={(t) => { const c = cambio(t); return `${terNombre(t)}: ${c.valor != null ? formatoCambio(c.valor, medida) : c.motivo ?? "sin dato"}${aparte(t) ? " (aparte: no cuenta para los colores)" : incompletas.includes(t) ? " (no comparable con otras comunidades)" : ""}`; }} />
      <div className="leyenda">
        <span><i style={{ background: BAJA[0] }} />Baja {uTxt} o más</span><span><i style={{ background: BAJA[1] }} />Baja menos de {uTxt}</span>
        <span><i style={{ background: CERO }} />Sin cambio</span>
        <span><i style={{ background: SUBE[0] }} />Sube menos de {uTxt}</span><span><i style={{ background: SUBE[1] }} />Sube {uTxt} o más</span>
      </div>
      <p className="nota">Colores: si el dato de {anio} es mayor o menor que el de {desde}; el tono oscuro, cambios de {uTxt} o más (la mitad de las comunidades, aproximadamente).
        Gris: sin cambio calculable. Ceuta y Melilla, aparte. {notaMedidaCambio(medida)}</p>
      {incompletas.length > 0 && <p className="nota"><i className="rayado" aria-hidden="true" /> Rayado: {incompletas.map(terNombre).join(", ")}. En {desde} o en {anio} su dato no
        es comparable con el de otras comunidades para esta selección; no cuenta para los colores.</p>}
      <SinCambio {...{ ters: CCAA17.filter((t) => !incompletas.includes(t)), cambio, terNombre, desde, anio }} />
    </section>);
}

function RankingCambio({ ind, anio, desde, medida, terNombre, cambio, inc, sel, onSel, dimEtiqueta }: PropsCambio & { dimEtiqueta: string }) {
  const filas = [...CCAA17, "18", "19"].map((t) => ({ t, c: cambio(t), inc: inc(t) }));
  const esp = cambio(ESPANA);
  if (filas.every((f) => f.c.valor == null) && esp.valor == null && filas.every((f) => f.c.motivo === "Sin dato")) return (
    <section className="panel"><h3>{conDim(dimEtiqueta, `Cambio ${desde}–${anio}`)}</h3><p>Sin valores por comunidad para esta selección.</p></section>);
  if (ind.sin_ranking) filas.sort((a, b) => terNombre(a.t).localeCompare(terNombre(b.t), "es"));
  else filas.sort((a, b) => (Number(a.inc.length > 0) - Number(b.inc.length > 0)) || (Number(a.c.valor == null) - Number(b.c.valor == null)) || ((b.c.valor ?? 0) - (a.c.valor ?? 0)));
  const vs = [...filas.map((f) => f.c.valor), esp.valor].filter((v): v is number => v != null);
  const lo = Math.min(0, ...vs), hi = Math.max(0, ...vs), rango = hi - lo || 1;
  const pos = (v: number) => ((v - lo) / rango) * 100;
  const pequenos = filas.filter((f) => f.c.valor != null && f.c.pequeno);
  const incompletas = filas.filter((f) => f.inc.length);
  return (
    <section className="panel"><h3>{conDim(dimEtiqueta, `Cambio ${queCambia(ind, medida)}, ${desde}–${anio}${ind.sin_ranking ? " (orden alfabético, sin puestos)" : ""}`)}</h3>
      <ol className="ranking cambio">
        {filas.map(({ t, c, inc: i }) => (
          <li key={t} className={(sel === t ? "sel " : "") + (t === "18" || t === "19" ? "aparte " : "") + (i.length ? "incompleta" : "")}><button aria-pressed={sel === t} onClick={() => onSel(t)}>
            <span className="r-nom">{terNombre(t)}{i.length > 0 && <sup title="Cobertura incompleta"> *</sup>}{c.pequeno && c.valor != null && <sup title="Recuento pequeño"> †</sup>}</span>
            <span className="r-barra">{c.valor != null && <i style={{ left: `${pos(Math.min(0, c.valor))}%`, width: `${(Math.abs(c.valor) / rango) * 100}%`, background: c.valor < 0 ? BAJA[0] : SUBE[1] }} />}
              <b className="cero" style={{ left: `${pos(0)}%` }} />
              {esp.valor != null && <b style={{ left: `${pos(esp.valor)}%` }} title={`España: ${formatoCambio(esp.valor, medida)}`} />}</span>
            <span className="r-val" title={c.motivo ?? undefined}>{c.valor != null ? formatoCambio(c.valor, medida) : "—"}</span>
          </button></li>))}
      </ol>
      <p className="nota">Azul: baja; naranja: sube. La raya fina es el cero{esp.valor != null ? <>; la oscura, el cambio del dato oficial de España ({formatoCambio(esp.valor, medida)})</> : <>; España: {esp.motivo?.toLocaleLowerCase("es") ?? "sin dato"}</>}.
        {" "}{notaMedidaCambio(medida)}</p>
      {pequenos.length > 0 && <p className="nota">† Recuento pequeño (menos de 20) en algún año: el cambio puede deberse a pocos casos ({pequenos.map((f) => terNombre(f.t)).join(", ")}).</p>}
      {incompletas.length > 0 && <p className="nota">* Barra rayada, sin puesto: en {desde} o en {anio} el dato de {incompletas.map((f) => terNombre(f.t)).join(", ")} no es comparable con el de otras comunidades.</p>}
      <SinCambio {...{ ters: filas.map((f) => f.t), cambio, terNombre, desde, anio }} />
    </section>);
}

// Líneas de cambio de serie: rojo oscuro si no es comparable, ámbar si es «comparar con cautela» (distintos del naranja de
// la comunidad y del azul de España).
const RUPT_NC = "#b42318", RUPT_CAUTELA = "#b7791f";
const COLOR_TER = (t: string) => t === ESPANA ? "var(--s1)" : "var(--s2)";

/** Un gráfico de líneas de la evolución, con su propia escala, las rupturas de esos territorios y el periodo elegido. */
function GraficoSerie({ ters, ind, anios, val, medida, terNombre, rs, tramo, titulo, etiqueta, referencia }: { ters: string[]; ind: Indicador; anios: number[];
  val: (t: string, a: number) => number | null; medida: Medida; terNombre: (c: string) => string; rs: Ruptura[]; tramo?: [number, number] | null; titulo?: string;
  /** Texto de cada punto (por defecto, la cifra); `referencia`: línea horizontal (el 100 del índice). */
  etiqueta?: (t: string, a: number) => string; referencia?: { valor: number; texto: string } }) {
  const W = 640, H = titulo ? 200 : 240, m = { l: 56, r: 16, t: 24, b: 28 };
  const vs = ters.flatMap((t) => anios.map((a) => val(t, a))).filter((v): v is number => v != null);
  const { tope: max, marcas } = ejeRedondo(Math.max(...vs, 0));
  const x = (a: number) => m.l + ((a - anios[0]) / Math.max(1, anios.length - 1)) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - (v / max) * (H - m.t - m.b);
  // Cambio de serie desde un año: una raya antes de ese año. Periodo cerrado (desde–hasta, p. ej., 2020): una franja sobre
  // esos años, no dos rayas (la segunda parecía otro cambio). Rojo si alguna no es comparable.
  const pos = new Map<number, { nc: boolean; rs: Ruptura[] }>();
  const franjas = new Map<string, { desde: number; hasta: number; nc: boolean; rs: Ruptura[] }>();
  for (const r of rs) {
    if (r.desde == null) continue;
    const nc = r.comparable_con_anteriores === false;
    if (r.hasta != null) {
      const k = `${r.desde}-${r.hasta}`, f = franjas.get(k) ?? { desde: r.desde, hasta: r.hasta, nc: false, rs: [] };
      f.nc ||= nc; f.rs.push(r); franjas.set(k, f);
    } else {
      const p = pos.get(r.desde) ?? { nc: false, rs: [] };
      p.nc ||= nc; p.rs.push(r); pos.set(r.desde, p);
    }
  }
  const textoRs = (lista: Ruptura[]) => lista.map((r) => `${periodoRuptura(r)}${r.comparable_con_anteriores === false ? " (no comparable)" : " (con cautela)"}: ${r.texto_fuente}`).join("\n");
  return <>
    {titulo && <h4 className="titulo-serie"><i style={{ background: COLOR_TER(ters[0]) }} />{titulo}</h4>}
    <svg viewBox={`0 0 ${W} ${H}`} className="evolucion" role="img" aria-label={`Evolución de ${ind.nombre}${titulo ? `, ${titulo}` : ""}`}>
      {tramo && (tramo[0] === tramo[1]
        ? <line x1={x(tramo[1])} x2={x(tramo[1])} y1={m.t} y2={H - m.b} stroke="var(--muted)" strokeOpacity={0.5}><title>Año elegido: {tramo[1]}</title></line>
        : <rect x={x(tramo[0])} width={x(tramo[1]) - x(tramo[0])} y={m.t} height={H - m.t - m.b} fill="var(--accent-soft)" opacity={0.7}><title>Periodo comparado: {tramo[0]}–{tramo[1]}</title></rect>)}
      {marcas.map((v) => <g key={v}><line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={m.l - 6} y={y(v) + 4} textAnchor="end" className="eje">{formatoEje(v, medida)}</text></g>)}
      {anios.filter((a, i) => i % 2 === 0 || a === anios[anios.length - 1]).map((a) => <text key={a} x={x(a)} y={H - 8} textAnchor="middle" className="eje">{a}</text>)}
      {referencia && <g><line x1={m.l} x2={W - m.r} y1={y(referencia.valor)} y2={y(referencia.valor)} stroke="var(--fg)" strokeOpacity={0.55} strokeDasharray="2 3" /></g>}
      {[...franjas.values()].map((f) => {
        const c = f.nc ? RUPT_NC : RUPT_CAUTELA, x0 = Math.max(m.l, x(f.desde - 0.5)), x1 = Math.min(W - m.r, x(f.hasta + 0.5));
        return <g key={`${f.desde}-${f.hasta}`}>
          <rect x={x0} width={x1 - x0} y={m.t} height={H - m.t - m.b} fill={c} fillOpacity={0.13} />
          <line x1={x0} x2={x1} y1={m.t} y2={m.t} stroke={c} strokeWidth={2} />
          {/* Si una raya empieza el mismo año, su etiqueta ya dice el año: no se repite. */}
          {!pos.has(f.desde) && <text x={(x0 + x1) / 2} y={m.t - 8} textAnchor="middle" className="eje" style={{ fill: c, fontWeight: 600 }}>{f.desde === f.hasta ? f.desde : `${f.desde}–${f.hasta}`}</text>}
          <title>{textoRs(f.rs)}</title></g>;
      })}
      {[...pos].map(([a, p]) => <g key={a}>
        <line x1={x(a - 0.5)} x2={x(a - 0.5)} y1={m.t - 4} y2={H - m.b} stroke={p.nc ? RUPT_NC : RUPT_CAUTELA} strokeWidth={1.6} strokeDasharray="5 3" />
        <text x={x(a - 0.5)} y={m.t - 8} textAnchor="middle" className="eje" style={{ fill: p.nc ? RUPT_NC : RUPT_CAUTELA, fontWeight: 600 }}>{a}</text>
        <title>{textoRs(p.rs)}</title></g>)}
      {ters.map((t) => {
        const pts = anios.map((a) => [a, val(t, a)] as const).filter(([, v]) => v != null) as [number, number][];
        return <g key={t}><polyline fill="none" stroke={COLOR_TER(t)} strokeWidth={2.2} points={pts.map(([a, v]) => `${x(a)},${y(v)}`).join(" ")} />
          {pts.map(([a, v]) => <circle key={a} cx={x(a)} cy={y(v)} r={2.6} fill={COLOR_TER(t)}><title>{etiqueta ? etiqueta(t, a) : `${terNombre(t)} ${a}: ${formato(v, medida)}`}</title></circle>)}</g>;
      })}
      {/* La etiqueta del 100, encima de las líneas y con halo para que se lea. */}
      {referencia && <text x={m.l + 12} y={y(referencia.valor) - 7} textAnchor="start" className="eje" style={{ paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 4 }}>{referencia.texto}</text>}
    </svg>
  </>;
}

function Evolucion({ ind, anios, val, medida, terNombre, ter, ruptAll, dim, tramo, dimEtiqueta }: Omit<P, "anio" | "n"> & { anios: number[]; ter: string; ruptAll: Ruptura[]; dim: string; tramo?: [number, number] | null; dimEtiqueta: string }) {
  const rupt = (ts: string[]) => [...new Map(ts.flatMap((t) => rupturasEntre(ruptAll, ind.tablas_rupturas, ind.universo, t, dim, anios[0] - 1, anios[anios.length - 1])).map((r) => [r.id, r])).values()];
  // Con número, España y una comunidad no caben en la misma escala (nunca dos ejes en un gráfico). Se dibujan juntas como
  // índice: cada serie dividida por su cifra de un mismo año (= 100). Es un cambio de escala de cada línea: las rupturas
  // significan lo mismo y la cifra real va en cada punto. Año base: el inicial de «Comparar años» o el primero con datos de ambas.
  const conIndice = medida === "valor" && ter !== ESPANA;
  const okBase = (a: number) => [ESPANA, ter].every((t) => (val(t, a) ?? 0) > 0);
  const preferida = tramo && tramo[0] !== tramo[1] ? tramo[0] : null;
  const baseIdx = !conIndice ? null : preferida != null && okBase(preferida) ? preferida : anios.find(okBase) ?? null;
  const separados = conIndice && baseIdx == null; // si no hay un año con dato de ambas, cada una en su gráfico
  const grupos = separados ? [[ter], [ESPANA]] : [[ESPANA, ...(ter !== ESPANA ? [ter] : [])]];
  const hayDatos = (ts: string[]) => ts.some((t) => anios.some((a) => val(t, a) != null));
  const visibles = grupos.filter(hayDatos);
  const rs = rupt(visibles.flat()).sort((a, b) => (a.desde ?? 0) - (b.desde ?? 0));
  const hayFranja = rs.some((r) => r.hasta != null);
  const hayNC = rs.some((r) => r.comparable_con_anteriores === false), hayCautela = rs.some((r) => r.comparable_con_anteriores !== false);
  const valIdx = (t: string, a: number) => { const v = val(t, a), b = baseIdx == null ? null : val(t, baseIdx); return v == null || !b ? null : (v / b) * 100; };
  const fmtIdx = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });
  const indiceProps = baseIdx == null ? {} : {
    val: valIdx, referencia: { valor: 100, texto: `${baseIdx} = 100` },
    etiqueta: (t: string, a: number) => `${terNombre(t)} ${a}: ${formato(val(t, a), "valor")} ${unidadBreve(ind, "valor")} (índice ${fmtIdx.format(valIdx(t, a) ?? 0)})`,
  };
  return (
    <section className="panel"><h3>{conDim(dimEtiqueta, `Evolución ${anios[0]}–${anios[anios.length - 1]}`)}</h3>
      <p className="sub">{ind.nombre} · {baseIdx != null ? `índice (${baseIdx} = 100)` : medida === "pct" ? ind.pct : unidadBreve(ind, medida)}</p>
      {baseIdx != null && <p className="nota">Con números, {terNombre(ter)} y España no caben en la misma escala. Por eso cada línea se muestra como
        índice: 100 es su propia cifra de {baseIdx}; 120 significa un 20 % más que ese año y 80, un 20 % menos. Así se compara cómo evoluciona
        cada una, no su tamaño. Las cifras reales aparecen al pasar el ratón por cada punto y en la tabla. Una línea roja entre {baseIdx} y otro año
        indica que esa comparación no vale.</p>}
      {separados && visibles.length > 1 && <p className="nota">Con números, {terNombre(ter)} y España van en gráficos separados, cada uno con su escala: no hay un año con dato de ambas para compararlas.</p>}
      {visibles.map((g) => <GraficoSerie key={g.join()} {...{ ters: g, ind, anios, val, medida, terNombre, tramo, rs: rupt(g), ...indiceProps }} titulo={separados ? terNombre(g[0]) : undefined} />)}
      <div className="leyenda">{!separados && visibles.flat().map((t) => <span key={t}><i style={{ background: COLOR_TER(t) }} />{terNombre(t)}</span>)}
        {hayNC && <span><i className="raya" style={{ borderColor: RUPT_NC }} />Cambio en la serie: no comparable</span>}
        {hayCautela && <span><i className="raya" style={{ borderColor: RUPT_CAUTELA }} />Cambio en la serie: comparar con cautela</span>}
        {hayFranja && <span><i className="franja" style={{ borderTopColor: rs.some((r) => r.hasta != null && r.comparable_con_anteriores === false) ? RUPT_NC : RUPT_CAUTELA }} />Franja: año aislado (no se compara igual con los de alrededor)</span>}</div>
      {rs.length > 0 && <Plegable resumen={`Cambios en la serie: ${[...rs.reduce((m, r) => m.set(periodoRuptura(r), (m.get(periodoRuptura(r)) ?? false) || r.comparable_con_anteriores === false), new Map<string, boolean>())]
          .sort().map(([a, nc]) => a + (nc ? " (no comparable)" : " (con cautela)")).join(", ")}`}
        abierto={false}><ul className="rupturas">{rs.map((r) => <li key={r.id} className={r.comparable_con_anteriores === false ? "no-comp" : ""}><strong>{periodoRuptura(r)}{r.comparable_con_anteriores === false ? (r.hasta != null ? " · no comparable con los años de alrededor" : " · no comparable con años anteriores") : " · comparar con cautela"}{r.origen === "observado" ? " · salto en los datos que la fuente no marca" : ""}:</strong> {r.texto_fuente}{r.efecto_observado && <> <em>Dato: {r.efecto_observado}</em></>}{r.nota_sobre_datos && <> <em>Nota sobre los datos: {r.nota_sobre_datos}</em></>}</li>)}</ul></Plegable>}
    </section>);
}

function Tabla({ ind, anio, base, s, rup, terNombre, dimEtiqueta, medidas }: { ind: Indicador; anio: number; base: number; s: Series[string]; rup: (t: string, a: number, b: number) => Ruptura[]; terNombre: (c: string) => string; dimEtiqueta: string; medidas: Medida[] }) {
  const ters = [ESPANA, ...CCAA17, "18", "19", "EX", "DE"].filter((t) => s[t]);
  const fila = (t: string) => {
    const f = s[t]?.[String(anio)] ?? [null, null, null];
    const f0 = s[t]?.[String(base)]?.[0] ?? null;
    const v = variacion(f0, f[0], rup(t, base, anio));
    return { t, f, f0, v };
  };
  const filas = ters.map(fila);
  // Con «Comparar años» (base distinta del año anterior) se añade el número del año inicial.
  const varios = base !== anio - 1;
  const varCab = varios ? `Cambio del número ${base}–${anio}` : "Variación anual";
  const csv = () => {
    const cab = ["territorio", "periodo", ind.dimension.nombre, "valor", ...(medidas.includes("tasa") ? ["tasa_por_1000"] : []), ...(medidas.includes("pct") ? ["pct_del_total"] : []), ...(varios ? [`valor_${base}`, `cambio_${base}_${anio}_pct`] : ["variacion_anual_pct"]), "nota_variacion", "unidad", ...(medidas.includes("tasa") ? ["denominador_tasa"] : []), "fuente", "tabla", "url", "estado", "fecha_fichero_fuente", "fecha_captura"];
    const lineas = filas.map(({ t, f, f0, v }) => [terNombre(t), anio, dimEtiqueta, f[0] ?? "", ...(medidas.includes("tasa") ? [f[1] ?? ""] : []), ...(medidas.includes("pct") ? [f[2] ?? ""] : []), ...(varios ? [f0 ?? ""] : []), v.valor ?? "", v.motivo ?? "", ind.unidad, ...(medidas.includes("tasa") ? [ind.tasa ?? ""] : []), ind.fuente, ind.tabla, ind.url, ind.estado, ind.fecha_fuente ? fechaPx(ind.fecha_fuente) : "", ind.fecha_captura]);
    const texto = [cab, ...lineas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" }));
    a.download = `${ind.id}-${varios ? `${base}-` : ""}${anio}.csv`; a.click();
  };
  return (
    <section className="panel"><h3>Tabla · {varios ? `${base} y ${anio}` : anio} · {dimEtiqueta}</h3>
      <div className="tabla-scroll"><table>
        <thead><tr><th>Territorio</th><th>Número{varios ? ` ${anio}` : ""}</th>{medidas.includes("tasa") && <th>Por 1.000</th>}{medidas.includes("pct") && <th>% del total</th>}{varios && <th>Número {base}</th>}<th>{varCab}</th></tr></thead>
        <tbody>{filas.map(({ t, f, f0, v }) => (<tr key={t} className={t === ESPANA ? "espana" : ""}>
          <td>{terNombre(t)}</td><td>{formato(f[0], "valor")}</td>
          {medidas.includes("tasa") && <td>{calidad(f[0]) === "oculta" ? "—" : formato(f[1], "tasa")}</td>}
          {medidas.includes("pct") && <td>{formato(f[2], "pct")}</td>}
          {varios && <td>{formato(f0, "valor")}</td>}
          <td>{v.valor != null ? formatoVar(v.valor) : <span className="no-comp">{v.motivo}</span>}</td></tr>))}</tbody>
      </table></div>
      <button className="boton" onClick={csv}>Descargar CSV (con fuente y notas)</button>
    </section>);
}

function Plegable({ resumen, children, abierto }: { resumen: string; children: React.ReactNode; abierto?: boolean }) {
  return (<details className="plegable" open={abierto}><summary>{resumen}</summary><div className="plegable-cuerpo">{children}</div></details>);
}

type Ejemplos = { hechos: Series; det: Series; ext: Series; aj: { filas: [number, string, number, number, number, number][] } };

/** Ejemplos de lectura con cifras de los mismos JSON que usa la web (nunca escritas a mano). */
function EjemplosLectura({ indice, terNombre }: { indice: Indice; terNombre: (c: string) => string }) {
  const [d, setD] = useState<Ejemplos | null>(null);
  useEffect(() => {
    const j = (f: string) => fetch(`/datos/${f}.json`).then((r) => r.json());
    Promise.all([j("hechos"), j("detenciones"), j("det_extranjeros"), j("ajuste_edad_sexo")])
      .then(([hechos, det, ext, aj]) => setD({ hechos, det, ext, aj }));
  }, []);
  if (!d) return <p className="cargando">Cargando ejemplos…</p>;
  const ultimo = (id: string) => indice.indicadores.find((i) => i.id === id)!.periodos[1];
  const a = ultimo("hechos"), CAT = "09";
  const tasa = (t: string) => d.hechos.T?.[t]?.[String(a)]?.[1] ?? null;
  const ad = ultimo("det_extranjeros");
  const pctExt = d.ext.T?.[ESPANA]?.[String(ad)]?.[2] ?? null;
  const det = (y: number) => d.det.T?.[CAT]?.[String(y)]?.[0] ?? null;
  const ac = Math.max(...d.aj.filas.map((f) => f[0]));
  const aj = (nac: string) => d.aj.filas.find((f) => f[0] === ac && f[1].startsWith(nac));
  const ext = aj("Extranjera"), esp = aj("Espa");
  const t = tasa(CAT);
  return (<ol className="ejemplos">
    <li><strong>Una tasa.</strong> En {a}, {terNombre(CAT)} registró {formato(t, "tasa")} infracciones penales por cada 1.000 habitantes
      (España: {formato(tasa(ESPANA), "tasa")}). Significa que la policía conoció unas {t != null ? Math.round(t) : "—"} infracciones por
      cada 1.000 residentes. <em>No</em> significa que {t != null ? Math.round(t) : "—"} de cada 1.000 personas sufrieran un delito: una persona
      puede sufrir varios, una infracción puede afectar a una empresa, y se cuentan también los hechos que afectan a no residentes,
      mientras que la población de referencia solo incluye a los residentes.</li>
    <li><strong>Un porcentaje de detenciones.</strong> En {ad}, el {formato(pctExt, "pct")} de las detenciones e investigaciones registradas en
      España correspondió a personas de nacionalidad extranjera. Es un porcentaje de actuaciones policiales, no de personas: una
      misma persona puede contar varias veces, e incluye a personas de paso que no residen en España. Por eso no se compara con
      el porcentaje de población extranjera residente.</li>
    <li><strong>Una tasa de condenas ajustada.</strong> En {ac}, la tasa de personas condenadas fue de {formato(ext?.[4], "tasa")} por 1.000
      habitantes adultos de nacionalidad extranjera y de {formato(esp?.[4], "tasa")} en la española. Si la población extranjera tuviera la
      misma estructura de edad y sexo que el conjunto de la población adulta, su tasa sería de {formato(ext?.[5], "tasa")} (española:
      {" "}{formato(esp?.[5], "tasa")}). La diferencia que queda no indica causas: el ajuste solo tiene en cuenta la edad y el sexo.</li>
    <li><strong>Un cambio en la serie.</strong> {terNombre(CAT)} pasó de {formato(det(2019), "valor")} detenciones e investigaciones en 2019 a
      {" "}{formato(det(2020), "valor")} en 2020. La web no calcula esa variación: desde 2020 la estadística incluye los datos de los Mossos
      d&apos;Esquadra, que antes no se contaban. El salto refleja ese cambio en la fuente, no un cambio en la realidad que
      se pueda medir con estos datos.</li>
  </ol>);
}

function Metodo({ indice }: { indice: Indice }) {
  const terNombre = (c: string) => indice.territorios.find((t) => t.cod === c)?.nombre ?? c;
  return (<main className="metodo"><div className="intro"><h1>Cómo leer los datos</h1>
    <p>Esta web reúne estadísticas oficiales del Ministerio del Interior y del INE por comunidad autónoma. Cada cifra indica su
      fuente, su fecha de descarga y su estado (provisional, consolidado o definitivo). La web describe los datos; no explica
      por qué suben o bajan.</p></div>
    <section className="panel claves"><h2>Antes de comparar, cuatro claves</h2>
      <ol><li><strong>Registrado no es lo mismo que ocurrido.</strong> Interior cuenta lo que llega a la policía; muchos delitos no se denuncian.</li>
        <li><strong>Hay tres estadísticas distintas</strong> (registros, detenciones y condenas) que no se suman ni se restan entre sí.</li>
        <li><strong>Las series tienen cambios.</strong> Cuando la fuente amplía su cobertura o cambia una ley, la web lo marca y no calcula la variación.</li>
        <li><strong>Las comunidades no siempre son comparables.</strong> Si a una comunidad le falta un cuerpo policial en un año, aparece rayada y sin puesto.</li></ol></section>
    <Plegable resumen="Ejemplos: cómo leer cada tipo de cifra" abierto><EjemplosLectura indice={indice} terNombre={terNombre} /></Plegable>
    <Plegable resumen="Glosario">
      <dl className="glosario">
        <dt>Hecho conocido</dt><dd>Infracción penal que llega a conocimiento de la policía por denuncia o por actuación de los propios agentes.</dd>
        <dt>Hecho esclarecido</dt><dd>Hecho conocido que Interior da por esclarecido por detención en flagrancia, identificación del autor, confesión verificada o pruebas sólidas; incluye también investigaciones que descartan que hubiera infracción. No equivale a una condena.</dd>
        <dt>Detención</dt><dd>Actuación policial que priva de libertad a una persona y la pone a disposición judicial.</dd>
        <dt>Investigado</dt><dd>Persona a la que se atribuye participación en un hecho sin privarla de libertad. Detenciones e investigados son actuaciones, no personas distintas, y no presuponen culpabilidad.</dd>
        <dt>Persona condenada</dt><dd>Persona con sentencia firme inscrita durante el año (INE). El delito puede ser de años anteriores, y el territorio es el del órgano judicial que dicta sentencia, no el de residencia.</dd>
        <dt>Tasa por 1.000 habitantes</dt><dd>Recuento dividido por la población residente y multiplicado por 1.000. Interior usa la población a 1 de enero; el INE, a 1 de julio.</dd>
        <dt>Tasa ajustada por edad y sexo</dt><dd>Tasa que tendría un grupo con la misma estructura de edad y sexo que una población de referencia. Solo se calcula para España.</dd>
        <dt>Provisional, consolidado, definitivo</dt><dd>Provisional: dato trimestral que puede cambiar. Consolidado: dato anual cerrado de Interior. Definitivo: dato anual del INE.</dd>
      </dl></Plegable>
    <Plegable resumen="Tres estadísticas que no se suman ni se comparan entre sí">
      <ul><li><strong>Infracciones registradas (Interior):</strong> hechos conocidos por la policía. No son todos los delitos (muchos no se denuncian) ni condenas.</li>
        <li><strong>Detenciones e investigados (Interior):</strong> actuaciones policiales, no personas distintas ni culpables. Presunción de inocencia.</li>
        <li><strong>Población condenada (INE):</strong> personas con sentencia firme inscrita en el año; el delito puede ser anterior y el territorio es el del juzgado.</li></ul>
      <p>No se calculan «tasas de conversión» de detenidos a condenados ni se cruzan tablas de estadísticas distintas.</p></Plegable>
    <Plegable resumen="Nacionalidad: qué se puede saber y qué no">
      <ul><li>Ninguna fuente oficial publica el cruce <strong>país concreto × tipo de delito × comunidad</strong>. La web no lo estima.</li>
        <li>Interior publica, por separado: país × comunidad (sin tipo de delito) y extranjeros en conjunto × tipo de delito × comunidad.</li>
        <li>El INE no publica países: solo española, extranjera y grupos (UE, África, América…).</li>
        <li>Nacionalidad no es país de nacimiento, origen ni situación administrativa. Las diferencias observadas no indican causas.</li>
        <li>Para detenciones no se dan tasas por población: incluyen a no residentes y cuentan actuaciones, no personas.</li></ul></Plegable>
    <Plegable resumen="Tasas: cada organismo usa su población de referencia">
      <ul><li><strong>Interior:</strong> población residente a 1 de enero del año (comprobado: reproduce 40,4 y 10,0 por 1.000 del Balance de 2025).</li>
        <li><strong>INE:</strong> población residente a 1 de julio del año, de 18 y más años (adultos) o de 14 a 17 (menores). Comprobado: reproduce las 25 tasas publicadas para 2025.</li>
        <li>Con recuentos de menos de 5 no se da tasa; de menos de 20, se avisa (criterio propio).</li></ul></Plegable>
    <Plegable resumen={`Cambios en las series (${indice.rupturas.length})`}>
      <ul>{indice.rupturas.map((r) => <li key={r.id}><strong>{r.desde == null ? "Todos los años" : periodoRuptura(r)}{r.origen === "observado" ? " · observado en los datos" : ""} · {r.comparable_con_anteriores === false ? (r.hasta != null ? "no comparable con los años de alrededor" : "no comparable con años anteriores") : r.comparable_con_anteriores === true ? "comparable en el tiempo; no entre territorios" : "comparar con cautela"}:</strong> {r.texto_fuente}{r.efecto_observado && <> <em>Dato: {r.efecto_observado}</em></>} {r.enlace && <a href={r.enlace} target="_blank" rel="noreferrer">Fuente oficial</a>}</li>)}</ul></Plegable>
    <Plegable resumen="Fuentes">
      <ul><li><a href="https://estadisticasdecriminalidad.ses.mir.es/" target="_blank" rel="noreferrer">Portal Estadístico de Criminalidad, Ministerio del Interior</a> (datos consolidados) y <a href="https://estadisticasdecriminalidad.ses.mir.es/publico/portalestadistico/balances.html" target="_blank" rel="noreferrer">Balance trimestral</a> (provisional, en su pestaña aparte).</li>
        <li><a href="https://www.ine.es/dyngs/Prensa/EPCAEPCM2025.htm" target="_blank" rel="noreferrer">INE, Estadística de la Población Condenada 2025</a> y Estadística Continua de Población.</li></ul></Plegable>
  </main>);
}

const fechaPx = (f: string) => f.replace(/(\d{4})(\d\d)(\d\d)/, "$3/$2/$1");

function BalanceVista({ indice, ter, onTer }: { indice: Indice; ter: string; onTer: (t: string) => void }) {
  const [b, setB] = useState<Balance | null>(null);
  const [cat, setCat] = useState("T");
  useEffect(() => { fetch("/datos/balance.json").then((r) => r.json()).then(setB); }, []);
  if (!b) return <main className="cargando">Cargando el Balance trimestral…</main>;
  const f8 = b.fecha_fichero_fuente;
  const antiguedad = Math.floor((Date.now() - Date.UTC(+f8.slice(0, 4), +f8.slice(4, 6) - 1, +f8.slice(6, 8))) / 864e5);
  const terNombre = (c: string) => indice.territorios.find((t) => t.cod === c)?.nombre ?? c;
  const catEt = b.categorias;
  const catNombre = catEt.find((c) => c.codigo === cat)?.etiqueta ?? cat;
  const dato = (t: string) => b.filas.find((f) => f[0] === t && f[1] === cat);
  // Rupturas que afecten al Balance entre los dos periodos (hoy ninguna: se comprueba igualmente).
  const rup = (t: string) => rupturasEntre(indice.rupturas, ["balance"], "Interior", t, "T", b.anio_anterior, b.anio);
  const fila = (t: string) => {
    const f = dato(t);
    if (!f) return null;
    const v = variacionBalance(f[2], f[3], f[4], rup(t));
    return { t, ant: f[2], act: f[3], v, pequeno: Math.min(f[2], f[3]) < 20 };
  };
  const ters = [ESPANA, ...CCAA17, "18", "19", "EX"];
  const filas = ters.map(fila).filter((x): x is NonNullable<ReturnType<typeof fila>> => x != null);
  const varTxt = (v: ReturnType<typeof variacionBalance>) => v.valor != null ? formatoVar(v.valor) : <span className="no-comp">{v.motivo}</span>;
  const csv = () => {
    const cab = ["territorio", "categoria_balance", b.periodos[0], b.periodos[1], "variacion_pct_fuente", "nota_variacion", "unidad", "estado", "fuente", "tabla", "url", "fichero_fuente", "descargado"];
    const lineas = filas.map(({ t, ant, act, v }) => [terNombre(t), catNombre, ant, act, v.valor ?? "", v.motivo ?? "", b.unidad, b.estado, b.fuente, b.tabla, b.url, fechaPx(b.fecha_fichero_fuente), b.fecha_captura]);
    const texto = [cab, ...lineas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + texto], { type: "text/csv;charset=utf-8" }));
    a.download = `balance-${b.trimestre}-${cat}.csv`; a.click();
  };
  const tarjeta = (t: string) => {
    const f = fila(t);
    if (!f) return null;
    return (<div className="tarjeta" key={t}>
      <div className="t-ter">{terNombre(t)} · {b.meses} {b.anio}</div>
      <div className="cifra"><strong className="t-valor">{formato(f.act, "valor")}</strong><span>infracciones conocidas</span></div>
      <div className="t-dim">{catNombre}</div>
      <div className="t-var">{b.meses} {b.anio_anterior}: {formato(f.ant, "valor")} · Variación: <strong>{varTxt(f.v)}</strong></div>
      {f.v.avisos.map((r) => <div className="t-aviso" key={r.id}>⚠ {r.desde}: {r.texto_fuente.slice(0, 160)}</div>)}
      {f.pequeno && <div className="t-aviso">Recuento pequeño (menos de 20): la variación puede ser muy grande con pocos casos.</div>}
    </div>);
  };
  return (
    <main>
      <div className="intro"><h1>Infracciones conocidas en {b.anio}, de {b.meses.replace("-", " a ")}</h1>
      </div>
      <div className="aviso-provisional"><strong>Provisional.</strong> Balance de criminalidad de Interior ({b.etiqueta}), publicado el {fechaPx(b.fecha_fichero_fuente)}:
        el dato más reciente, acumulado del año. Las series anuales consolidadas llegan hasta {indice.indicadores.find((i) => i.id === "hechos")?.periodos[1]}.
        {" "}<details className="mini"><summary>Por qué va aparte</summary>Usa otra clasificación (13 categorías) y datos sin consolidar: no se
        mezcla con los anuales, no se calculan tasas y no se extrapola al año completo. La variación es la que publica la fuente,
        respecto al mismo periodo de {b.anio_anterior}.</details></div>
      {antiguedad > 120 && <p className="aviso-provisional"><strong>Puede haber un Balance más reciente.</strong> Este se publicó hace {antiguedad} días e
        Interior publica uno cada trimestre: consulta <a href={b.pagina} target="_blank" rel="noreferrer">todos los Balances</a>.</p>}
      <section className="controles">
        <label>Categoría del Balance
          <select value={cat} onChange={(x) => setCat(x.target.value)}>
            {catEt.map((c) => <option key={c.codigo} value={c.codigo}>{"  ".repeat(c.nivel)}{c.etiqueta}</option>)}
          </select>
        </label>
        <label>Comunidad
          <select value={ter} onChange={(x) => onTer(x.target.value)}>
            {[ESPANA, ...CCAA17, "18", "19"].map((t) => <option key={t} value={t}>{terNombre(t)}</option>)}
          </select>
        </label>
      </section>
      <section className="tarjetas">{tarjeta(ESPANA)}{ter !== ESPANA && tarjeta(ter)}</section>
      <section className="panel"><h3>Tabla · {catNombre} · acumulado {b.meses}</h3>
        <div className="tabla-scroll"><table>
          <thead><tr><th>Territorio</th><th>{b.anio_anterior}</th><th>{b.anio}</th><th>Variación</th></tr></thead>
          <tbody>{filas.map(({ t, ant, act, v, pequeno }) => (<tr key={t} className={(t === ESPANA ? "espana " : "") + (t === ter ? "sel" : "")}>
            <td>{terNombre(t)}{pequeno && " *"}</td><td>{formato(ant, "valor")}</td><td>{formato(act, "valor")}</td><td>{varTxt(v)}</td></tr>))}</tbody>
        </table></div>
        <p className="nota">Orden fijo de territorios, sin puestos. * Menos de 20 casos en alguno de los dos periodos: la variación puede ser muy grande con pocos casos. «En el extranjero»: hechos registrados fuera de España; no es una comunidad.</p>
        <button className="boton" onClick={csv}>Descargar CSV (con fuente y notas)</button>
      </section>
      <section className="avisos">
        <Plegable resumen={`Avisos de este dato (${b.avisos.length})`}><ul>{b.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul></Plegable>
        {b.nota_fuente && <Plegable resumen="Nota literal de la fuente"><p className="literal">{b.nota_fuente}</p></Plegable>}
        <p className="fuente">Fuente: {b.fuente}, {b.etiqueta}, tabla <a href={b.url} target="_blank" rel="noreferrer">{b.tabla}</a> (<a href={b.pagina} target="_blank" rel="noreferrer">todos los Balances</a>).
          Estado: {b.estado}. Fichero de la fuente: {fechaPx(b.fecha_fichero_fuente)}. Descargado: {b.fecha_captura.split("-").reverse().join("/")}.</p>
      </section>
    </main>);
}

type Ajuste = { tabla: string; url: string; tabla_poblacion: string; url_poblacion: string; fecha_captura: string;
  metodo: string; extranjera: string; fuente: string; filas: [number, string, number, number, number, number][] };

/** D5: tasa bruta y ajustada por edad y sexo, solo España, siempre juntas. */
function GraficoAjuste({ aj, cambios }: { aj: Ajuste; cambios: Ruptura[] }) {
  const W = 640, H = 250, m = { l: 40, r: 16, t: 14, b: 28 };
  const anios = [...new Set(aj.filas.map((f) => f[0]))].sort((a, b) => a - b);
  const { tope, marcas } = ejeRedondo(Math.max(...aj.filas.map((f) => Math.max(f[4], f[5]))));
  const x = (a: number) => m.l + ((a - anios[0]) / Math.max(1, anios.length - 1)) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - (v / tope) * (H - m.t - m.b);
  const series = [
    { nac: "Extranjera", col: 5, color: "var(--s2)", guion: "", nombre: "Extranjera, ajustada" },
    { nac: "Extranjera", col: 4, color: "var(--s2)", guion: "5 4", nombre: "Extranjera, bruta" },
    { nac: "Española", col: 5, color: "var(--s1)", guion: "", nombre: "Española, ajustada" },
    { nac: "Española", col: 4, color: "var(--s1)", guion: "5 4", nombre: "Española, bruta" },
  ];
  return (<>
    <svg viewBox={`0 0 ${W} ${H}`} className="evolucion" role="img" aria-label="Tasa bruta y ajustada por nacionalidad, España">
      {marcas.map((v) => <g key={v}><line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={m.l - 6} y={y(v) + 4} textAnchor="end" className="eje">{formatoEje(v, "tasa")}</text></g>)}
      {anios.filter((a, i) => i % 2 === 0 || a === anios[anios.length - 1]).map((a) => <text key={a} x={x(a)} y={H - 8} textAnchor="middle" className="eje">{a}</text>)}
      {cambios.filter((r) => r.desde! > anios[0] && r.desde! <= anios[anios.length - 1]).map((r) => <line key={r.id} x1={x(r.desde! - 0.5)} x2={x(r.desde! - 0.5)} y1={m.t} y2={H - m.b} stroke={r.comparable_con_anteriores === false ? RUPT_NC : RUPT_CAUTELA} strokeWidth={1.6} strokeDasharray="5 3"><title>{r.desde}: {r.texto_fuente}</title></line>)}
      {series.map((s) => {
        const pts = anios.map((a) => [a, aj.filas.find((f) => f[0] === a && f[1] === s.nac)?.[s.col] as number | undefined] as const).filter(([, v]) => v != null) as [number, number][];
        return <g key={s.nombre}><polyline fill="none" stroke={s.color} strokeWidth={s.guion ? 1.6 : 2.4} strokeDasharray={s.guion} points={pts.map(([a, v]) => `${x(a)},${y(v)}`).join(" ")} />
          {pts.map(([a, v]) => <circle key={a} cx={x(a)} cy={y(v)} r={s.guion ? 0 : 2.6} fill={s.color}><title>{s.nombre} {a}: {formato(v, "tasa")}</title></circle>)}
          <text x={x(anios[anios.length - 1]) - 4} y={y(pts[pts.length - 1][1]) + (s.guion ? 14 : -11)} textAnchor="end" className="eje etiqueta-linea" fill={s.color}>{s.nombre}</text></g>;
      })}
    </svg>
    <div className="leyenda"><span><i style={{ background: "var(--s2)" }} />Extranjera</span><span><i style={{ background: "var(--s1)" }} />Española</span>
      <span>Línea continua: ajustada · discontinua: bruta</span>{cambios.length > 0 && <span><i className="raya" style={{ borderColor: cambios.some((r) => r.comparable_con_anteriores === false) ? RUPT_NC : RUPT_CAUTELA }} />Cambio en la serie{cambios.every((r) => r.comparable_con_anteriores !== false) ? " (comparar con cautela)" : ""}</span>}</div>
  </>);
}

function AjusteEdadSexo({ rupturas }: { rupturas: Ruptura[] }) {
  const [aj, setAj] = useState<Ajuste | null>(null);
  useEffect(() => { fetch("/datos/ajuste_edad_sexo.json").then((r) => r.json()).then(setAj); }, []);
  if (!aj) return null;
  const anios = [...new Set(aj.filas.map((f) => f[0]))].sort((a, b) => b - a);
  const dato = (a: number, nac: string) => aj.filas.find((f) => f[0] === a && f[1] === nac);
  const cambios = rupturas.filter((r) => r.fuente === "Todas" && r.desde != null && r.tablas === "todas");
  const nacs = ["Española", "Extranjera", "Total"];
  const csv = () => {
    const cab = ["periodo", "nacionalidad", "condenados", "poblacion_18_y_mas_1_julio", "tasa_bruta_por_1000", "tasa_ajustada_por_1000", "metodo", "fuente", "tablas", "fecha_captura"];
    const lineas = aj.filas.map((f) => [...f, aj.metodo, aj.fuente, `${aj.tabla} y ${aj.tabla_poblacion}`, aj.fecha_captura]);
    const texto = [cab, ...lineas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" }));
    el.download = "condenados-tasa-ajustada-edad-sexo.csv"; el.click();
  };
  return (
    <section className="panel ajuste">
      <h2>España: tasa bruta y tasa ajustada por edad y sexo</h2>
      <p>Las tasas de condena cambian mucho con la edad y el sexo, y cada nacionalidad tiene una estructura de edad y sexo distinta.
        La <strong>tasa ajustada</strong> calcula la tasa que tendría cada grupo con la misma estructura de edad y sexo que el
        conjunto de la población residente adulta. No tiene en cuenta otros factores y no indica causas.</p>
      <GraficoAjuste {...{ aj, cambios }} />
      {(() => { const e = dato(anios[0], "Extranjera"), s = dato(anios[0], "Española"); return e && s && (
        <p className="lectura"><strong>Cómo se lee:</strong> en {anios[0]}, la tasa bruta de la nacionalidad extranjera fue de {formato(e[4], "tasa")}
          {" "}por 1.000 y la de la española, de {formato(s[4], "tasa")}. Con la misma estructura de edad y sexo, serían {formato(e[5], "tasa")}
          {" "}y {formato(s[5], "tasa")}. La diferencia que queda no indica causas.</p>); })()}
      <Plegable resumen="Tabla con todas las cifras"><div className="tabla-scroll"><table>
        <thead><tr><th rowSpan={2}>Año</th>{nacs.map((n) => <th key={n} colSpan={n === "Total" ? 1 : 2}>{n}</th>)}</tr>
          <tr><th>Bruta</th><th>Ajustada</th><th>Bruta</th><th>Ajustada</th><th>Bruta</th></tr></thead>
        <tbody>{anios.map((a) => {
          const c = cambios.find((r) => r.desde === a);
          return <tr key={a} className={a === anios[0] ? "espana" : ""}>
            <td>{a}{c && <span className="no-comp" title={c.texto_fuente}> *</span>}</td>
            {nacs.flatMap((n) => {
              const f = dato(a, n);
              const celdas = [<td key={n + "b"}>{formato(f?.[4], "tasa")}</td>];
              if (n !== "Total") celdas.push(<td key={n + "a"}><strong>{formato(f?.[5], "tasa")}</strong></td>);
              return celdas;
            })}
          </tr>;
        })}</tbody>
      </table></div></Plegable>
      <p className="nota">Por 1.000 habitantes de 18 y más años de cada nacionalidad, población residente a 1 de julio (INE).
        {cambios.length > 0 && <> * Año con cambio en la serie (ver «Cómo se calcula»).</>}</p>
      <Plegable resumen="Cómo se calcula">
        <ul><li>{aj.metodo}</li>
          <li>En el total, la tasa bruta y la ajustada coinciden: es la propia población de referencia.</li>
          {cambios.map((r) => <li key={r.id}>* {r.desde}: {r.texto_fuente}</li>)}
          <li>Personas condenadas por sexo, 9 tramos de edad y nacionalidad: tabla {aj.tabla}. Nacionalidad extranjera: {aj.extranjera}.</li>
          <li>Población por sexo, edad y nacionalidad a 1 de julio: tabla {aj.tabla_poblacion}, agrupada en los mismos tramos.</li>
          <li>Comprobado: la tasa bruta de 2025 reproduce la publicada por el INE (7,4 total; 6,1 española; 15,3 extranjera).</li>
          <li>Solo para España: no hay población por comunidad, edad y nacionalidad a la vez (decisión D4).</li></ul>
      </Plegable>
      <p className="fuente">Cálculo propio con datos del {aj.fuente}: <a href={aj.url}>tabla {aj.tabla}</a> y <a href={aj.url_poblacion}>tabla {aj.tabla_poblacion}</a> · definitivo · descarga del {aj.fecha_captura.split("-").reverse().join("/")}</p>
      <button className="boton" onClick={csv}>Descargar CSV (con método y fuente)</button>
    </section>);
}
