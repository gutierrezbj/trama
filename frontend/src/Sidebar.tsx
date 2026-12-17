import { CATEGORY_LABELS, type Named, type Stats } from "./api";
import { CATEGORY_ICONS, IconCloud, IconFormatos, IconPlay, IconSparkle, IconFolder, IconHeart, IconPlus, IconSearch, IconSelection } from "./icons";

export type ViewName = "explore" | "collections" | "selections" | "favorites" | "formatos" | "import" | "copias" | "ia";
export interface View {
  name: ViewName;
  id?: string;
  category?: string;
}

interface Props {
  view: View;
  stats: Stats | null;
  pinned?: Named[];
  categories: string[];
  open: boolean;
  onNavigate: (v: View) => void;
  presenting?: boolean;
  onPresenting?: (v: boolean) => void;
}

export function Sidebar({ view, stats, pinned = [], categories, open, onNavigate, presenting = false, onPresenting }: Props) {
  const is = (name: ViewName, category?: string) => (view.name === name && (category === undefined || view.category === category) && (category !== undefined || !view.category) ? "page" : undefined);
  return (
    <nav className={`sidebar${open ? " open" : ""}`} aria-label="Navegación principal">
      <div className="brand">
        <img className="brand-mark" src="/logo.png" alt="" aria-hidden="true" />
        <div>
          <span className="brand-name">TRAMA</span>
          <span className="brand-sub">Un producto de JRGB</span>
        </div>
      </div>
      <button type="button" className="nav-item" aria-current={is("explore")} onClick={() => onNavigate({ name: "explore" })}><IconSearch />Explorar</button>
      <button type="button" className="nav-item" aria-current={view.name === "formatos" ? "page" : undefined} onClick={() => onNavigate({ name: "formatos" })}><IconFormatos />Formatos</button>
      {pinned.map((p) => (
        <button type="button" key={p.id} className="nav-item nav-pinned" aria-current={view.name === "selections" && view.id === p.id ? "page" : undefined} onClick={() => onNavigate({ name: "selections", id: p.id })}>
          <IconSelection />{p.name}{p.count ? <span className="count">{p.count}</span> : null}
        </button>
      ))}
      <button type="button" className="nav-item" aria-current={view.name === "collections" ? "page" : undefined} onClick={() => onNavigate({ name: "collections" })}><IconFolder />Colecciones</button>
      <button type="button" className="nav-item" aria-current={view.name === "selections" ? "page" : undefined} onClick={() => onNavigate({ name: "selections" })}><IconSelection />Proyectos</button>
      <button type="button" className="nav-item" aria-current={is("favorites")} onClick={() => onNavigate({ name: "favorites" })}><IconHeart />Favoritos{stats && stats.favorites > 0 && <span className="count">{stats.favorites}</span>}</button>

      <div className="nav-section">Recursos</div>
      {categories.map((c) => {
        const Icon = CATEGORY_ICONS[c] ?? CATEGORY_ICONS.otros;
        const n = stats?.categories[c] ?? 0;
        if (n === 0 && ["imagenes", "documentacion", "otros", "plantillas", "fondos"].includes(c)) return null;
        return (
          <button type="button" key={c} className="nav-item" aria-current={is("explore", c)} onClick={() => onNavigate({ name: "explore", category: c })}>
            <Icon />{CATEGORY_LABELS[c] ?? c}
            {n > 0 && <span className="count">{n}</span>}
          </button>
        );
      })}

      <div className="sidebar-bottom">
        {presenting && (
          <button type="button" className="nav-item presenting-exit" onClick={() => onPresenting?.(false)} title="Salir del modo presentación (Alt+P)">✕ Salir de presentación</button>
        )}
        <div className="nav-section">Ajustes</div>
        <button type="button" className="nav-item" onClick={() => onPresenting?.(true)} title="Oculta avisos técnicos para grabar o enseñar la biblioteca (Alt+P)"><IconPlay />Modo presentación</button>
        <button type="button" className="nav-item" aria-current={view.name === "import" ? "page" : undefined} onClick={() => onNavigate({ name: "import" })}><IconPlus />Fuentes y packs</button>
        <button type="button" className="nav-item" aria-current={view.name === "copias" ? "page" : undefined} onClick={() => onNavigate({ name: "copias" })}><IconCloud />Drive y copias</button>
        <button type="button" className="nav-item" aria-current={view.name === "ia" ? "page" : undefined} onClick={() => onNavigate({ name: "ia" })}><IconSparkle />IA de visión</button>
      </div>
    </nav>
  );
}
