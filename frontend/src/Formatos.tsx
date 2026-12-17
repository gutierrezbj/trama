import { useEffect, useMemo, useRef, useState } from "react";
import { api, type FormatoFicha, type Formatos } from "./api";
import { useAsync, useInterval, useReducedMotion } from "./hooks";
import { IconClose, IconExternal, IconFormatos, IconPlay, IconRefresh, IconSliders } from "./icons";

interface Props {
  query: string;
  slug: string | null;
  onOpen: (slug: string | null) => void;
  onSynced: () => void;
}

type Tab = "fichas" | "pieles" | "animaciones";
type Campo = "capa" | "estado" | "motor" | "formato" | "coste";
const CAMPOS: { campo: Campo; etiqueta: string }[] = [
  { campo: "capa", etiqueta: "Capa" },
  { campo: "estado", etiqueta: "Estado" },
  { campo: "motor", etiqueta: "Motor" },
  { campo: "formato", etiqueta: "Formato" },
  { campo: "coste", etiqueta: "Coste" },
];
const SIN_PIEZA = "Sin tipo de pieza";

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const valores = (f: FormatoFicha, campo: Campo): string[] => {
  const v = f[campo];
  return Array.isArray(v) ? v : v ? [v] : [];
};
const texto = (f: FormatoFicha) =>
  plano([f.nombre, f.slug, f.para_que_sirve, f.como_se_dispara, f.motor, f.capa, f.estado, f.coste, ...(f.piezas ?? []), ...(f.usado_en ?? []), f.notas].filter(Boolean).join(" "));
const fecha = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
};
const fechaHora = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export function FormatosView({ query, slug, onOpen, onSynced }: Props) {
  const data = useAsync(() => api.formatos(), []);
  const [tab, setTab] = useState<Tab>("fichas");
  const [todo, setTodo] = useState(false);
  const [pieza, setPieza] = useState("");
  const [filtros, setFiltros] = useState<Record<Campo, string>>({ capa: "", estado: "", motor: "", formato: "", coste: "" });
  const [mas, setMas] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const lastFocus = useRef<HTMLElement | null>(null);

  const d: Formatos | null = data.data;
  const syncing = pidiendo || !!d?.estado.syncing;
  useInterval(() => data.reload(true), 1500, syncing);
  useEffect(() => { if (d && !d.estado.syncing) setPidiendo(false); }, [d]);

  const fichas = d?.fichas ?? [];
  const indice = useMemo(() => new Map(fichas.map((f) => [f.slug, texto(f)])), [fichas]);
  const terminos = useMemo(() => plano(query).split(/\s+/).filter(Boolean), [query]);

  const casa = (f: FormatoFicha) =>
    (!pieza || (f.piezas ?? []).includes(pieza)) &&
    CAMPOS.every(({ campo }) => !filtros[campo] || valores(f, campo).includes(filtros[campo])) &&
    terminos.every((t) => (indice.get(f.slug) ?? "").includes(t));
  const coinciden = useMemo(() => fichas.filter(casa), [fichas, pieza, filtros, terminos, indice]);  // eslint-disable-line react-hooks/exhaustive-deps
  const visibles = todo ? coinciden : coinciden.filter((f) => f.probada);
  const ocultas = coinciden.length - visibles.length;

  const base = todo ? fichas : fichas.filter((f) => f.probada);
  const piezas = useMemo(() => {
    const n = new Map<string, number>();
    for (const f of base) for (const p of f.piezas ?? []) n.set(p, (n.get(p) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  }, [base]);  // eslint-disable-line react-hooks/exhaustive-deps
  const opciones = useMemo(() => {
    const out = {} as Record<Campo, string[]>;
    for (const { campo } of CAMPOS) out[campo] = [...new Set(fichas.flatMap((f) => valores(f, campo)))].sort((a, b) => a.localeCompare(b, "es"));
    return out;
  }, [fichas]);

  const grupos = useMemo(() => {
    if (pieza) return [[pieza, visibles] as const];
    const m = new Map<string, FormatoFicha[]>();
    for (const f of visibles) {
      const k = f.piezas?.[0] ?? SIN_PIEZA;
      m.set(k, [...(m.get(k) ?? []), f]);
    }
    return [...m.entries()].sort((a, b) => (a[0] === SIN_PIEZA ? 1 : b[0] === SIN_PIEZA ? -1 : b[1].length - a[1].length || a[0].localeCompare(b[0], "es")));
  }, [visibles, pieza]);

  const abierta = slug ? fichas.find((f) => f.slug === slug) ?? null : null;
  const abrir = (s: string, el: HTMLElement) => { lastFocus.current = el; onOpen(s); };
  const cerrar = () => { onOpen(null); lastFocus.current?.focus(); };
  const actualizar = async () => {
    setFallo(null);
    setPidiendo(true);
    try {
      await api.formatosSync();
      onSynced();
      data.reload(true);
    } catch (e) {
      setPidiendo(false);
      setFallo((e as Error).message);
    }
  };
  const limpiar = () => { setPieza(""); setFiltros({ capa: "", estado: "", motor: "", formato: "", coste: "" }); };
  const hayFiltros = !!pieza || CAMPOS.some(({ campo }) => filtros[campo]);
  const e = d?.estado;
  const vacio = !!d && fichas.length === 0;

  return (
    <div className="fx">
      <div className="view-head fx-head">
        <div>
          <h1>Formatos</h1>
          <p>Lo que hemos probado y cómo se fabrica.</p>
        </div>
        <button type="button" className="btn" onClick={actualizar} disabled={!e?.configured || syncing} title={e && !e.configured ? "Falta configurar el repositorio del catálogo en el servidor" : undefined}>
          <IconRefresh />{syncing ? "Actualizando…" : "Actualizar"}
        </button>
      </div>

      {data.error && <div className="notice warn">{data.error}</div>}
      {fallo && <div className="notice warn">{fallo}</div>}
      {e?.error && <div className="notice warn">No se pudo actualizar: {e.error}{e.synced_at ? ` Se muestra la copia del ${fechaHora(e.synced_at)}.` : ""}</div>}
      {e?.aviso && <div className="notice warn">{e.aviso}</div>}
      {e && !e.configured && <div className="notice">El catálogo no está conectado en este servidor{e.synced_at ? `; se muestra la copia del ${fechaHora(e.synced_at)}` : ""}. Faltan <code>TRAMA_FORMATOS_REPO</code> y <code>TRAMA_FORMATOS_TOKEN</code>.</div>}

      {d && (d.pieles.length > 0 || d.animaciones.length > 0) && (
        <div className="fx-tabs" role="tablist" aria-label="Qué ver">
          {([["fichas", "Formatos", fichas.length], ["pieles", "Pieles", d.pieles.length], ["animaciones", "Animaciones", d.animaciones.length]] as const).map(([k, label, n]) => (
            <button type="button" key={k} role="tab" aria-selected={tab === k} className="fx-tab" onClick={() => setTab(k)}>{label}<span>{n}</span></button>
          ))}
        </div>
      )}

      {tab === "fichas" && d && !vacio && (
        <>
          <div className="filters fx-filters">
            <button type="button" className="chip" aria-pressed={!todo} onClick={() => { setTodo(false); setFiltros((f) => ({ ...f, estado: "" })); }}>Lo probado</button>
            <button type="button" className="chip" aria-pressed={todo} onClick={() => setTodo(true)}>Todo</button>
            <button type="button" className="chip chip-icon" aria-pressed={mas} aria-expanded={mas} aria-label="Más filtros" title="Más filtros" onClick={() => setMas((v) => !v)}><IconSliders /></button>
            <span className="count" role="status">{visibles.length} de {fichas.length} fichas</span>
          </div>
          <div className="fx-piezas">
            <button type="button" className="chip chip-tag" aria-pressed={!pieza} onClick={() => setPieza("")}>Todas las piezas</button>
            {piezas.map(([p, n]) => (
              <button type="button" key={p} className="chip chip-tag" aria-pressed={pieza === p} onClick={() => setPieza(pieza === p ? "" : p)}>{p}<span className="n">{n}</span></button>
            ))}
          </div>
          {mas && (
            <div className="more-filters fx-more">
              {CAMPOS.map(({ campo, etiqueta }) => (
                <label key={campo}>{etiqueta}
                  <select value={filtros[campo]} onChange={(ev) => { setFiltros((f) => ({ ...f, [campo]: ev.target.value })); if (campo === "estado" && ev.target.value) setTodo(true); }}>
                    <option value="">Cualquiera</option>
                    {opciones[campo].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}

          {visibles.length === 0 && (
            <div className="empty">
              <h2>Nada con esos filtros</h2>
              <p>{ocultas > 0 ? `Hay ${ocultas} ${ocultas === 1 ? "ficha" : "fichas"} sin probar o sin ejemplo que sí casan.` : "Prueba con otra búsqueda o quita filtros."}</p>
              <p className="row" style={{ justifyContent: "center", marginTop: 12 }}>
                {ocultas > 0 && <button type="button" className="btn primary" onClick={() => setTodo(true)}>Ver todo</button>}
                {hayFiltros && <button type="button" className="btn" onClick={limpiar}>Quitar filtros</button>}
              </p>
            </div>
          )}
          {grupos.map(([nombre, lista]) => (
            <section key={nombre} className="fx-group" aria-label={nombre}>
              <h2>{nombre}<span>{lista.length}</span></h2>
              <div className="fx-grid">
                {lista.map((f) => <Poster key={f.slug} f={f} selected={f.slug === slug} reduced={reduced} onOpen={abrir} />)}
              </div>
            </section>
          ))}
          {visibles.length > 0 && ocultas > 0 && (
            <p className="fx-more-hint"><button type="button" className="btn ghost" onClick={() => setTodo(true)}>Hay {ocultas} más sin probar o sin ejemplo · Ver todo</button></p>
          )}
        </>
      )}

      {tab === "pieles" && d && (
        <div className="fx-grid fx-wide">
          {d.pieles.map((p) => (
            <article key={p.slug} className="fx-info">
              <div className="fx-poster static">{p.miniatura_url ? <img src={p.miniatura_url} alt="" loading="lazy" /> : <div className="fx-blank"><IconFormatos /></div>}</div>
              <h3>{p.nombre}</h3>
              {p.estado && <span className="tiny">{p.estado}</span>}
              {p.resumen && <p>{p.resumen}</p>}
              {p.paleta && (
                <div className="fx-paleta">
                  {p.paleta.filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex)).map((c) => <span key={c.nombre + c.hex} title={`${c.nombre} · ${c.hex}${c.rol ? ` · ${c.rol}` : ""}`} style={{ background: c.hex }} />)}
                </div>
              )}
              {p.tipografias && <span className="tiny">{[...new Set(Object.values(p.tipografias).map((t) => t.familia))].join(" · ")}</span>}
            </article>
          ))}
        </div>
      )}

      {tab === "animaciones" && d && (
        <div className="fx-grid fx-wide">
          {d.animaciones.map((a) => (
            <article key={a.slug} className="fx-info">
              <div className="fx-poster static">{a.miniatura_url ? <img src={a.miniatura_url} alt="" loading="lazy" /> : <div className="fx-blank"><IconFormatos /></div>}</div>
              <h3>{a.nombre}</h3>
              {a.descripcion && <p>{a.descripcion}</p>}
            </article>
          ))}
        </div>
      )}

      {vacio && !data.loading && (
        <div className="empty"><h2>Todavía no hay catálogo</h2><p>{e?.configured ? "Pulsa «Actualizar» para traerlo." : "Falta conectarlo en el servidor."}</p></div>
      )}

      {e?.synced_at && (
        <footer className="fx-foot">
          Catálogo a día de {fecha(e.generado)} · commit <code>{e.commit?.slice(0, 7)}</code> · comprobado el {fechaHora(e.checked_at)}
        </footer>
      )}

      {abierta && <Ficha f={abierta} onClose={cerrar} />}
    </div>
  );
}

function Poster({ f, selected, reduced, onOpen }: { f: FormatoFicha; selected: boolean; reduced: boolean; onOpen: (slug: string, el: HTMLElement) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const tactil = useRef(false);
  const [playing, setPlaying] = useState(false);
  const thumb = f.miniaturas[0];
  const play = () => { video.current?.play().then(() => setPlaying(true)).catch(() => undefined); };
  const stop = () => {
    const v = video.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
    setPlaying(false);
  };
  const probado = f.estado === "Probado" || f.estado === "En uso";
  return (
    <article className="fx-card" aria-current={selected ? "true" : undefined}>
      <button
        type="button"
        className="fx-poster"
        aria-label={f.muestra_url ? `${f.nombre}: reproducir la muestra o abrir la ficha` : `Abrir la ficha de ${f.nombre}`}
        onPointerDown={(e) => { tactil.current = e.pointerType !== "mouse"; }}
        onPointerEnter={(e) => { if (e.pointerType === "mouse" && !reduced) play(); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") stop(); }}
        onClick={(e) => {
          if (f.muestra_url && tactil.current && !playing) { play(); return; }
          onOpen(f.slug, e.currentTarget);
        }}
      >
        {f.muestra_url
          ? <video ref={video} src={thumb ? f.muestra_url : `${f.muestra_url}#t=0.1`} poster={thumb} muted loop playsInline preload={thumb ? "none" : "metadata"} />
          : thumb
            ? <img src={thumb} alt="" loading="lazy" />
            : <div className="fx-blank"><IconFormatos /><span>Sin ejemplo</span></div>}
        {f.muestra_url && !playing && <span className="fx-play"><IconPlay /></span>}
        {f.estado && <span className={`fx-estado${probado ? " ok" : ""}`}>{f.estado}</span>}
      </button>
      <div className="fx-meta">
        <button type="button" className="fx-name" onClick={(e) => onOpen(f.slug, e.currentTarget)}>{f.nombre}</button>
        <span className="tiny">{[f.motor, f.coste].filter(Boolean).join(" · ")}</span>
        {f.galeria_externa && <a className="fx-link" href={f.galeria_externa} target="_blank" rel="noopener noreferrer"><IconExternal />Ver galería</a>}
      </div>
    </article>
  );
}

function Notas({ md }: { md: string }) {
  const items: { nivel: number; texto: string }[] = [];
  for (const linea of md.split("\n")) {
    const m = linea.match(/^(\s*)-\s+(.*)$/);
    if (m) items.push({ nivel: m[1].length >= 2 ? 1 : 0, texto: m[2] });
    else if (linea.trim() && items.length) items[items.length - 1].texto += ` ${linea.trim()}`;
    else if (linea.trim()) items.push({ nivel: 0, texto: linea.trim() });
  }
  return (
    <ul className="fx-notas">
      {items.map((it, i) => (
        <li key={i} className={it.nivel ? "sub" : undefined}>
          {it.texto.split(/(`[^`]+`)/).map((t, j) => (t.startsWith("`") && t.endsWith("`") && t.length > 2 ? <code key={j}>{t.slice(1, -1)}</code> : t))}
        </li>
      ))}
    </ul>
  );
}

function Ficha({ f, onClose }: { f: FormatoFicha; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [foto, setFoto] = useState(0);
  useEffect(() => { setFoto(0); close.current?.focus(); }, [f.slug]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const datos: [string, string | undefined][] = [
    ["Estado", f.estado], ["Capa", f.capa], ["Motor", f.motor], ["Coste", f.coste],
    ["Formato", f.formato?.join(" · ")], ["Cantidad", f.cantidad !== undefined ? String(f.cantidad) : undefined],
  ];
  return (
    <>
      <div className="fx-scrim" onClick={onClose} />
      <aside className="fx-panel" role="dialog" aria-modal="true" aria-label={`Ficha de ${f.nombre}`}>
        <div className="inspector-head">
          <h2>{f.nombre}</h2>
          <button type="button" ref={close} className="icon-btn" aria-label="Cerrar ficha" onClick={onClose}><IconClose /></button>
        </div>
        <div className="inspector-body">
          {(f.muestra_url || f.miniaturas.length > 0) && (
            <div className="fx-player">
              {f.muestra_url && foto === 0
                ? <video key={f.muestra_url} src={f.muestra_url} poster={f.miniaturas[0]} controls muted loop playsInline autoPlay />
                : <img src={f.miniaturas[f.muestra_url ? foto - 1 : foto]} alt={`Ejemplo de ${f.nombre}`} />}
            </div>
          )}
          {f.miniaturas.length + (f.muestra_url ? 1 : 0) > 1 && (
            <div className="fx-thumbs">
              {f.muestra_url && <button type="button" aria-pressed={foto === 0} onClick={() => setFoto(0)} aria-label="Ver la muestra"><IconPlay /></button>}
              {f.miniaturas.map((u, i) => {
                const k = f.muestra_url ? i + 1 : i;
                return <button type="button" key={u} aria-pressed={foto === k} onClick={() => setFoto(k)} aria-label={`Ver el ejemplo ${i + 1}`}><img src={u} alt="" /></button>;
              })}
            </div>
          )}
          {f.galeria_externa && <a className="btn block" href={f.galeria_externa} target="_blank" rel="noopener noreferrer"><IconExternal />Ver galería</a>}
          {f.para_que_sirve && <section><h3 className="section-title">Para qué sirve</h3><p className="fx-text">{f.para_que_sirve}</p></section>}
          {f.piezas && f.piezas.length > 0 && <div className="tags">{f.piezas.map((p) => <span key={p} className="tag">{p}</span>)}</div>}
          <dl className="facts">
            {datos.filter(([, v]) => v).map(([k, v]) => <div className="fact" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {f.como_se_dispara && <section><h3 className="section-title">Cómo se dispara</h3><p className="fx-text">{f.como_se_dispara}</p></section>}
          {f.entrada && ((f.entrada.requiere?.length ?? 0) > 0 || (f.entrada.opcional?.length ?? 0) > 0) && (
            <section>
              <h3 className="section-title">Qué necesita</h3>
              {(f.entrada.requiere?.length ?? 0) > 0 && <p className="fx-text"><span className="muted">Requiere: </span>{f.entrada.requiere!.join(" · ")}</p>}
              {(f.entrada.opcional?.length ?? 0) > 0 && <p className="fx-text"><span className="muted">Admite: </span>{f.entrada.opcional!.join(" · ")}</p>}
            </section>
          )}
          {f.donde_vive && <section><h3 className="section-title">Dónde vive</h3><p className="path">{f.donde_vive}</p></section>}
          {f.usado_en && f.usado_en.length > 0 && <section><h3 className="section-title">Usado en</h3><ul className="fx-notas">{f.usado_en.map((u) => <li key={u}>{u}</li>)}</ul></section>}
          {f.notas && <section><h3 className="section-title">Notas</h3><Notas md={f.notas} /></section>}
        </div>
      </aside>
    </>
  );
}
