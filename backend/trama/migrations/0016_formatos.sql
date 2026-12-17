-- Catálogo de formatos (E5, ADR-004): espejo de solo lectura de un catalogo.json externo.
CREATE TABLE formatos_estado (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  commit_sha TEXT,
  generado TEXT,
  version INTEGER,
  synced_at TEXT,                  -- última copia buena
  checked_at TEXT,                 -- última comprobación, buena o no
  error TEXT,
  aviso TEXT
);
INSERT INTO formatos_estado(id) VALUES (1);

CREATE TABLE formatos_items (
  tipo TEXT NOT NULL,              -- ficha | piel | animacion
  slug TEXT NOT NULL,
  posicion INTEGER NOT NULL,
  datos TEXT NOT NULL,
  PRIMARY KEY (tipo, slug)
);

CREATE TABLE formatos_media (
  path TEXT PRIMARY KEY,           -- ruta en el repositorio de origen (ejemplos/…)
  sha TEXT NOT NULL,
  size INTEGER NOT NULL,
  file TEXT NOT NULL               -- nombre dentro de <datos>/formatos/media
);
