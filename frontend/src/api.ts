// Cliente de la API de TRAMA. Todos los archivos se resuelven por ID en el backend.

export type MediaKind = "video" | "audio" | "image" | "other";
export type PreviewKind = "video" | "video_alpha" | "audio" | "image" | "lut_demo" | "pdf" | "still" | "none";
export type PreviewStatus = "pending" | "ready" | "failed" | "unsupported" | "archived";
export type Bg = "dark" | "light" | "checker";

export interface Summary {
  duration_s: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  frames: number | null;
  rotation: number | null;
  orientation: "horizontal" | "vertical" | "square" | null;
  alpha_format: boolean | null;
  alpha_used: boolean | null;
  codec: string | null;
  pix_fmt: string | null;
  container: string | null;
  has_audio: boolean;
  sample_rate: number | null;
  channels: number | null;
  bits: number | null;
  media_kind: MediaKind;
}

export interface Location {
  id: string;
  source_id: string;
  source_label: string;
  rel_path: string;
  file_name: string;
  status: "available" | "offline" | "archived";
  size: number;
  last_seen_at: string;
  kind: "local" | "pack" | "drive";
  external_id?: string | null;
  checksum?: string | null;
  verified_at?: string | null;
  pack_id?: string | null;
  pack_label?: string | null;
  inner_path?: string | null;
  entry_status?: string | null;
  entry_error?: string | null;
  unsafe_reason?: string | null;
}

export interface PreviewsStatus {
  pending: number;
  total: number;
  packs_queued: number;
  running: { status: string; message: string | null; progress: number } | null;
}

export interface Pack {
  id: string;
  source_id: string;
  rel_path: string;
  label: string;
  size: number;
  status: "pending" | "indexing" | "indexed" | "failed" | "offline";
  entries_total: number;
  entries_media: number;
  entries_unsafe: number;
  license?: License;
  already_identical?: number;
  already_similar?: number;
  bytes_total: number;
  error: string | null;
  indexed_at: string | null;
  extracted: number;
  extracted_bytes: number;
  failed: number;
  active_job: { id: string; kind: string; status: string; progress: number; message: string | null } | null;
  zip_present: boolean;
  drive_file_id?: string | null;
  drive_md5?: string | null;
  drive_verified_at?: string | null;
  folders?: PackFolder[];
  unsafe_entries?: { inner_path: string; unsafe_reason: string }[];
  failed_entries?: { id: string; inner_path: string; error: string }[];
}

export interface PackFolder {
  path: string;
  depth: number;
  entries: number;
  media: number;
  extracted: number;
  bytes: number;
  extracted_bytes: number;
  unsafe: number;
}

export interface Storage {
  data_dir: string;
  cache_bytes: number;
  cache_max_bytes: number;
  derivatives_bytes: number;
  disk_free_bytes: number;
  disk_total_bytes: number;
  min_free_bytes: number;
}

export interface Asset {
  id: string;
  title: string;
  original_title: string;
  /** file: del nombre del archivo; folder: armado con las carpetas; human: puesto a mano. */
  title_source: "file" | "folder" | "human";
  category: string;
  category_source: "inferred" | "human";
  description: string;
  description_source: "none" | "human" | "inferred";
  tags: string[];
  /** Deducidas de las carpetas y de lo medido (nivel 1); no se editan a mano. */
  auto_tags: string[];
  /** Puestas por la IA de visión (nivel 2) y el modelo que las puso. */
  ai_tags: string[];
  ai_model: string | null;
  favorite: boolean;
  created_at: string;
  updated_at: string;
  version: {
    id: string;
    sha256: string;
    identity_kind: "sha256" | "provisional";
    size: number;
    ext: string;
    media_kind: MediaKind;
    analysis_status: "pending" | "running" | "done" | "failed";
    analysis_error: string | null;
    analyzed_at: string | null;
  };
  summary: Summary;
  available: boolean;
  remote_available: boolean;
  in_drive: boolean;
  archived: boolean;
  extractable: boolean;
  duplicate_of: string | null;
  required_app: string | null;
  provider_preview: { asset_id: string; title: string; thumb_url: string | null } | null;
  lut: { title: string | null; size_3d: number | null; size_1d: number | null } | null;
  lut_demo_url: string | null;
  locations: Location[];
  derivatives: Record<string, { status: string; error: string | null; width: number | null; height: number | null }>;
  preview: { kind: PreviewKind; status: PreviewStatus; backgrounds: Bg[] };
  thumb_url: string | null;
  waveform_url: string | null;
  in_selections: string[];
  video_links?: string[];
  pages?: number | null;
  in_collections: string[];
  /** Heredada de sus packs: con que uno tenga licencia, cuenta como licensed. */
  license: License;
  /** Posibles versiones del mismo recurso en otro archivo (huella visual); solo en la ficha. */
  /** Solo MOGRT: vídeos que enseñan el efecto (tutorial de su colección y el mismo efecto en vídeo). */
  related_videos?: { asset_id: string; title: string; why: string; ext: string; duration_s: number | null; thumb_url: string | null }[];
  twins?: { asset_id: string; title: string; ext: string; size: number; width: number | null; height: number | null; duration_s: number | null; pack: string | null; diff: number; thumb_url: string | null }[];
  analysis?: unknown;
  jobs?: Job[];
  item_note?: string;
}

export interface AssetList {
  items: Asset[];
  total: number;
  limit: number;
  offset: number;
}

export interface Named {
  id: string;
  name: string;
  description?: string;
  notes?: string;
  count?: number;
  cover_asset_id?: string | null;
  pinned?: number;
  created_at: string;
  updated_at: string;
}

export interface Job {
  id: string;
  kind: "import" | "analyze" | "derive" | "index_pack" | "extract" | "drive_upload" | "backup" | "pack_upload" | "preview_pack";
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  attempts: number;
  progress: number;
  message: string | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
  asset_id?: string | null;
  asset_title?: string | null;
  import_id?: string | null;
}

export interface JobsSummary {
  by_status: Record<string, Record<string, number>>;
  totals: Record<string, number>;
}

export interface Import {
  id: string;
  source_id: string;
  sub_path: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  total_files: number;
  processed: number;
  added: number;
  updated: number;
  unchanged: number;
  offline: number;
  errors: { path: string; error: string }[];
  message: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface Source {
  id: string;
  label: string;
  path: string;
  exists: boolean;
  locations: number;
}

export interface Browse {
  source_id: string;
  path: string;
  parent: string | null;
  dirs: { name: string; path: string; media_files: number; zip_files: number }[];
  zips: { name: string; path: string; size: number; pack_id: string | null; pack_status: string | null; entries_media: number | null }[];
  media_files: number;
}

export interface AuthStatus {
  mode: "off" | "password";
  password_set: boolean;
  cookie_secure: boolean;
  misconfigured: boolean;
  authenticated?: boolean;
}

export interface DriveStatus {
  configured: boolean;
  connected: boolean;
  folder_name: string;
  scope: string;
  client_file: string | null;
  redirect_uri: string | null;
  account: string | null;
  folder_id: string | null;
  files?: number;
  packs?: number;
  quota?: { usage: number; limit: number | null };
  error: string | null;
}

export interface Backup {
  id: string;
  path: string;
  created_at: string;
  db_sha256: string;
  db_bytes: number;
  derivatives_bytes: number;
  derivatives_files: number;
  assets: number;
  status: "done" | "failed" | "uploaded";
  drive_file_id: string | null;
  error: string | null;
  present: boolean;
}

export interface Config {
  version: string;
  data_dir: string;
  categories: string[];
  tools: { ok: boolean; ffmpeg?: string; ffprobe?: string; error?: string };
  sources: Source[];
  auth: AuthStatus;
  drive: DriveStatus;
  backups_dir: string;
}

export interface Stats {
  total: number;
  favorites: number;
  categories: Record<string, number>;
  analysis_pending: number;
  analysis_failed: number;
  archived: number;
  packs: number;
}

export interface TagCount {
  tag: string;
  count: number;
  kind: "manual" | "carpeta" | "medida" | "color" | "ia";
}

export interface AiResult {
  description: string;
  tags: string[];
  cost_usd: number;
  seconds: number;
  error: string | null;
}

export interface AiRun {
  id: string;
  status: "queued" | "running" | "done" | "failed";
  created_at: string;
  models: string[];
  visual_total: number;
  summary: { model: string; done: number; errors: number; cost_usd: number; avg_seconds: number | null; projected_cost_usd: number | null; projected_hours: number | null; wins: number }[];
  items: { version_id: string; asset_id: string; title: string; category: string; auto_tags: string[]; sheet_url: string; results: Record<string, AiResult>; vote: string | null }[];
  ties: number;
  none: number;
}

export interface AiFull {
  id: string;
  status: "queued" | "running" | "done" | "stopped" | "failed";
  model: string;
  created_at: string;
  finished_at: string | null;
  done: number;
  errors: number;
  cost_usd: number;
  progress: number;
  message: string | null;
}

export type License = "licensed" | "reference" | "unknown";
export const LICENSE_LABELS: Record<License, string> = { licensed: "Con licencia", reference: "Solo referencia", unknown: "Sin indicar" };

export interface ExternalItem {
  id: string;
  source: string;
  name: string;
  category: string;
  size_bytes: number | null;
  page_url: string;
  cover_url: string;
  description: string;
  tags: string[];
}

export interface FormatoFicha {
  slug: string;
  nombre: string;
  capa?: string;
  estado?: string;
  para_que_sirve?: string;
  piezas?: string[];
  motor?: string;
  formato?: string[];
  coste?: string;
  cantidad?: number;
  donde_vive?: string;
  como_se_dispara?: string;
  usado_en?: string[];
  entrada?: { requiere?: string[]; opcional?: string[] };
  notas?: string;
  miniaturas: string[];
  muestra_url: string | null;
  galeria_externa: string | null;
  probada: boolean;
}

export interface FormatoPiel {
  slug: string;
  nombre: string;
  estado?: string;
  resumen?: string;
  paleta?: { nombre: string; hex: string; rol?: string }[];
  tipografias?: Record<string, { familia: string; uso?: string }>;
  miniatura_url: string | null;
}

export interface FormatoAnimacion {
  slug: string;
  nombre: string;
  descripcion?: string;
  miniatura_url: string | null;
}

export interface FormatosEstado {
  configured: boolean;
  commit: string | null;
  generado: string | null;
  version: number | null;
  synced_at: string | null;
  checked_at: string | null;
  error: string | null;
  aviso: string | null;
  syncing: boolean;
}

export interface Formatos {
  estado: FormatosEstado;
  fichas: FormatoFicha[];
  pieles: FormatoPiel[];
  animaciones: FormatoAnimacion[];
}

export interface AssetFilters {
  q?: string;
  category?: string[];
  alpha?: boolean;
  orientation?: string;
  max_duration?: number;
  min_duration?: number;
  availability?: "available" | "offline" | "archived";
  favorite?: boolean;
  analysis?: string;
  collection_id?: string;
  selection_id?: string;
  pack_id?: string;
  media_kind?: string;
  duplicates?: boolean;
  tag?: string[];
  /** Esconde lo que solo abre Adobe (MOGRT, .aep, .prproj, .look). */
  usable?: boolean;
  license?: License;
  sort?: string;
  limit?: number;
  offset?: number;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...(init?.headers || {}) },
  });
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.dispatchEvent(new CustomEvent("trama:unauthorized"));
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail ?? data);
    } catch {
      /* sin cuerpo */
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const qs = (params: Record<string, unknown>) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    sp.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
};

export const api = {
  config: () => request<Config>("/api/config"),
  stats: () => request<Stats>("/api/stats"),
  /** Recuento dentro de lo que se está viendo (mismos filtros que la galería). */
  tags: (f: AssetFilters = {}) => request<TagCount[]>(`/api/tags${qs({ ...f, sort: undefined, limit: undefined, offset: undefined } as Record<string, unknown>)}`),
  assets: (f: AssetFilters) => request<AssetList>(`/api/assets${qs(f as Record<string, unknown>)}`),
  asset: (id: string) => request<Asset>(`/api/assets/${id}`),
  patchAsset: (id: string, body: Partial<Pick<Asset, "title" | "description" | "tags" | "category" | "favorite">>) =>
    request<Asset>(`/api/assets/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  reanalyze: (id: string) => request<Asset>(`/api/assets/${id}/reanalyze`, { method: "POST" }),
  extractAsset: (id: string) => request<{ job_id: string | null; message?: string }>(`/api/assets/${id}/extract`, { method: "POST" }),
  releaseAsset: (id: string) => request<{ released: number }>(`/api/assets/${id}/release`, { method: "POST" }),

  packs: () => request<Pack[]>("/api/packs"),
  pack: (id: string) => request<Pack>(`/api/packs/${id}`),
  indexPacks: (sourceId: string, path: string) =>
    request<{ packs: { pack_id: string; label: string; job_id: string }[] }>("/api/packs/index", { method: "POST", body: JSON.stringify({ source_id: sourceId, path }) }),
  reindexPack: (id: string) => request<{ job_id: string }>(`/api/packs/${id}/reindex`, { method: "POST" }),
  patchPack: (id: string, label: string) => request<Pack>(`/api/packs/${id}`, { method: "PATCH", body: JSON.stringify({ label }) }),
  setPackLicense: (id: string, license: License) => request<Pack>(`/api/packs/${id}`, { method: "PATCH", body: JSON.stringify({ license }) }),
  extractPack: (id: string, prefix = "", entryIds: string[] = []) =>
    request<{ job_id: string | null; entries: number; bytes: number; message?: string }>(`/api/packs/${id}/extract`, { method: "POST", body: JSON.stringify({ prefix, entry_ids: entryIds }) }),
  packDriveUpload: (id: string) => request<{ job_id: string | null; message: string | null }>(`/api/packs/${id}/drive-upload`, { method: "POST" }),
  previewsStatus: () => request<PreviewsStatus>("/api/packs/previews"),
  previewsAll: () => request<{ queued: number; unreachable: number }>("/api/packs/previews", { method: "POST" }),
  packsDriveScan: () => request<{ in_drive: number; new: number; updated: number; other_files: number }>("/api/packs/drive-scan", { method: "POST" }),
  packsDriveUploadAll: () => request<{ queued: number; already_in_drive: number; zip_missing: number; bytes: number }>("/api/packs/drive-upload-all", { method: "POST" }),
  releasePack: (id: string, prefix = "", entryIds: string[] = []) =>
    request<{ released: number }>(`/api/packs/${id}/release`, { method: "POST", body: JSON.stringify({ prefix, entry_ids: entryIds }) }),
  storage: () => request<Storage>("/api/storage"),
  externalSearch: (q: string, limit = 6) => request<{ total: number; items: ExternalItem[] }>(`/api/external/search${qs({ q, limit })}`),

  aiStatus: () => request<{ openai: boolean; local: boolean; default_models: string[] }>("/api/ai/status"),
  aiTest: (models: string[] = [], size = 50) => request<{ run_id: string; models: string[] }>("/api/ai/test", { method: "POST", body: JSON.stringify({ models, size }) }),
  aiLatest: () => request<AiRun | null>("/api/ai/runs/latest"),
  aiRetry: (runId: string) => request<{ retrying: number }>(`/api/ai/runs/${runId}/retry`, { method: "POST" }),
  aiFull: (model: string, maxUsd: number) => request<{ run_id: string; pending: number }>("/api/ai/full", { method: "POST", body: JSON.stringify({ model, max_usd: maxUsd }) }),
  aiPending: (model: string) => request<{ model: string; pending: number; cost_usd: number; minutes: number }>(`/api/ai/pending${qs({ model })}`),
  aiFullLatest: () => request<AiFull | null>("/api/ai/full/latest"),
  aiVote: (runId: string, versionId: string, winner: string) =>
    request<{ ok: boolean }>(`/api/ai/runs/${runId}/vote`, { method: "POST", body: JSON.stringify({ version_id: versionId, winner }) }),

  authStatus: () => request<AuthStatus>("/api/auth/status"),
  login: (password: string) => request<{ ok: boolean }>("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  driveStatus: () => request<DriveStatus>("/api/drive/status"),
  driveAuthStart: () => request<{ url: string }>("/api/drive/auth/start", { method: "POST" }),
  driveDisconnect: () => request<{ ok: boolean }>("/api/drive/disconnect", { method: "POST" }),
  driveUploadAsset: (id: string) => request<{ job_id: string | null; message: string | null }>(`/api/assets/${id}/drive-upload`, { method: "POST" }),
  driveUploadSelection: (id: string) => request<{ queued: number; skipped_offline: number }>(`/api/selections/${id}/drive-upload`, { method: "POST" }),
  driveVerifyAsset: (id: string) => request<{ ok: boolean }>(`/api/assets/${id}/drive-verify`, { method: "POST" }),

  backups: () => request<{ backups: Backup[]; dir: string; keep: number; last_job: Job | null }>("/api/backups"),
  createBackup: (label: string, upload: boolean) => request<{ job_id: string }>("/api/backups", { method: "POST", body: JSON.stringify({ label, upload }) }),
  verifyBackup: (id: string) => request<{ ok: boolean; error?: string; derivatives_present?: number; derivatives_files?: number; assets?: number }>(`/api/backups/${id}/verify`),

  collections: () => request<Named[]>("/api/collections"),
  collection: (id: string) => request<Named & { assets: Asset[] }>(`/api/collections/${id}`),
  createCollection: (name: string, description = "") =>
    request<Named>("/api/collections", { method: "POST", body: JSON.stringify({ name, description }) }),
  patchCollection: (id: string, body: { name?: string; description?: string }) =>
    request<Named>(`/api/collections/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteCollection: (id: string) => request<void>(`/api/collections/${id}`, { method: "DELETE" }),
  addToCollection: (id: string, assetId: string) => request<void>(`/api/collections/${id}/assets/${assetId}`, { method: "PUT" }),
  removeFromCollection: (id: string, assetId: string) =>
    request<void>(`/api/collections/${id}/assets/${assetId}`, { method: "DELETE" }),

  selections: () => request<Named[]>("/api/selections"),
  selection: (id: string) => request<Named & { items: Asset[] }>(`/api/selections/${id}`),
  createSelection: (name: string, notes = "") =>
    request<Named>("/api/selections", { method: "POST", body: JSON.stringify({ name, notes }) }),
  patchSelection: (id: string, body: { name?: string; notes?: string; pinned?: boolean }) =>
    request<Named>(`/api/selections/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteSelection: (id: string) => request<void>(`/api/selections/${id}`, { method: "DELETE" }),
  addToSelection: (id: string, assetId: string) => request<void>(`/api/selections/${id}/items/${assetId}`, { method: "PUT" }),
  removeFromSelection: (id: string, assetId: string) =>
    request<void>(`/api/selections/${id}/items/${assetId}`, { method: "DELETE" }),
  patchSelectionItem: (id: string, assetId: string, note: string) =>
    request<void>(`/api/selections/${id}/items/${assetId}`, { method: "PATCH", body: JSON.stringify({ note }) }),
  orderSelection: (id: string, assetIds: string[]) =>
    request<void>(`/api/selections/${id}/order`, { method: "PUT", body: JSON.stringify({ asset_ids: assetIds }) }),

  sources: () => request<Source[]>("/api/fs/sources"),
  browse: (sourceId: string, path: string) => request<Browse>(`/api/fs/browse${qs({ source_id: sourceId, path })}`),
  imports: () => request<Import[]>("/api/imports"),
  createImport: (sourceId: string, path: string) =>
    request<Import>("/api/imports", { method: "POST", body: JSON.stringify({ source_id: sourceId, path }) }),
  cancelImport: (id: string) => request<void>(`/api/imports/${id}/cancel`, { method: "POST" }),
  jobs: (status?: string) => request<Job[]>(`/api/jobs${qs({ status, limit: 200 })}`),
  jobsSummary: () => request<JobsSummary>("/api/jobs/summary"),
  retryJob: (id: string) => request<void>(`/api/jobs/${id}/retry`, { method: "POST" }),
  cancelJob: (id: string) => request<void>(`/api/jobs/${id}/cancel`, { method: "POST" }),
  retryFailed: () => request<{ retried: number }>("/api/jobs/retry-failed", { method: "POST" }),

  formatos: () => request<Formatos>("/api/formatos"),
  formatosSync: () => request<{ job_id: string }>("/api/formatos/sync", { method: "POST" }),
};

export const previewUrl = (asset: Asset, bg: Bg = "dark") =>
  asset.preview.kind === "image" && !asset.available && asset.thumb_url
    ? asset.thumb_url  // imagen aún dentro del pack: su miniatura
    : `/api/assets/${asset.id}/preview${asset.preview.kind === "video_alpha" ? `?bg=${bg}` : ""}`;
export const originalUrl = (asset: Asset, inline = false) => `/api/assets/${asset.id}/original${inline ? "?inline=1" : ""}`;

export const CATEGORY_LABELS: Record<string, string> = {
  vfx: "VFX",
  overlays: "Overlays",
  transiciones: "Transiciones",
  animacion: "Animación",
  fondos: "Fondos",
  imagenes: "Imágenes",
  color: "Color",
  plantillas: "Plantillas",
  audio: "Audio de producción",
  documentacion: "Documentación",
  otros: "Otros",
};

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds - m * 60);
  return `${m}:${String(s).padStart(2, "0")} min`;
}

export function formatClock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "--:--";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds - m * 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const EXT_LABELS: Record<string, string> = {
  ".mogrt": "Plantilla MOGRT",
  ".aep": "Proyecto After Effects",
  ".prproj": "Proyecto Premiere",
  ".drp": "Proyecto Resolve",
  ".drfx": "Plantilla Fusion",
  ".look": "Look",
  ".cube": "LUT 3D",
  ".3dl": "LUT 3D",
  ".psd": "Photoshop",
  ".exr": "Imagen EXR",
  ".pdf": "Documento PDF",
};

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes && bytes !== 0) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
