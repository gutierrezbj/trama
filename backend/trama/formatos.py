"""Catálogo de formatos (E5, ADR-004): espejo de solo lectura de un `catalogo.json` publicado en
un repositorio privado de GitHub, con sus miniaturas y clips de `ejemplos/`."""
from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

from .config import Settings
from .db import Database, loads, new_id, now_iso

VERSIONES = {2}
ESTADOS_PROBADOS = {"En uso", "Probado"}
IMAGEN_EXT = {".jpg", ".jpeg", ".png", ".webp"}
CLIP_EXT = {".mp4", ".webm"}
MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm"}
MEDIA_MAX_BYTES = 5 * 1024 * 1024
CATALOGO_MAX_BYTES = 20 * 1024 * 1024
CADA = timedelta(hours=24)
CADA_TRAS_ERROR = timedelta(hours=1)
_RUTA = re.compile(r"^ejemplos(/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$")
_SHA = re.compile(r"^[0-9a-f]{40}([0-9a-f]{24})?$")
_TIPOS = (("ficha", "fichas"), ("piel", "pieles"), ("animacion", "animaciones"))


class FormatosError(RuntimeError):
    pass


def ruta_valida(ruta) -> bool:
    return isinstance(ruta, str) and bool(_RUTA.match(ruta)) and ".." not in ruta and Path(ruta).suffix.lower() in MIME


def _rutas_de(tipo: str, item: dict) -> list[str]:
    if tipo == "ficha":
        ejemplo = item.get("ejemplo")
        rutas = list(ejemplo) if isinstance(ejemplo, list) else []
        rutas.append(item.get("muestra"))
    else:
        rutas = [item.get("miniatura")]
    return [r for r in rutas if ruta_valida(r)]


def _validar(catalogo) -> dict[str, list[dict]]:
    if not isinstance(catalogo, dict):
        raise FormatosError("catalogo.json no es un objeto")
    out: dict[str, list[dict]] = {}
    for tipo, clave in _TIPOS:
        lista = catalogo.get(clave, [])
        if not isinstance(lista, list):
            raise FormatosError(f"catalogo.json: «{clave}» no es una lista")
        vistos: set[str] = set()
        for item in lista:
            if not isinstance(item, dict) or not isinstance(item.get("slug"), str) or not isinstance(item.get("nombre"), str):
                raise FormatosError(f"catalogo.json: hay una entrada de «{clave}» sin slug o sin nombre")
            if item["slug"] in vistos:
                raise FormatosError(f"catalogo.json: slug repetido en «{clave}»: {item['slug']}")
            vistos.add(item["slug"])
        out[tipo] = lista
    return out


def _pedir(http: httpx.Client, url: str, accept: str, params: dict | None = None) -> httpx.Response:
    try:
        r = http.get(url, params=params, headers={"Accept": accept})
    except httpx.HTTPError as exc:
        raise FormatosError(f"Sin conexión con GitHub ({exc.__class__.__name__})") from None
    if r.status_code in (401, 403):
        raise FormatosError(f"GitHub rechazó el token ({r.status_code}). Revisa TRAMA_FORMATOS_TOKEN y sus permisos.")
    if r.status_code == 404:
        raise FormatosError("GitHub no encuentra el repositorio, la rama o el archivo (404). Revisa TRAMA_FORMATOS_REPO y que el token pueda leerlo.")
    if r.status_code != 200:
        raise FormatosError(f"GitHub respondió {r.status_code}")
    return r


def _fila_estado(db: Database) -> dict:
    return dict(db.one("SELECT * FROM formatos_estado WHERE id = 1"))


def _anotar(db: Database, **campos) -> None:
    sets = ", ".join(f"{k} = ?" for k in campos)
    with db.tx() as conn:
        conn.execute(f"UPDATE formatos_estado SET {sets} WHERE id = 1", tuple(campos.values()))


def sync(db: Database, settings: Settings, transport=None, force: bool = False) -> dict:
    if not settings.formatos_configured:
        raise FormatosError("Formatos no está configurado: faltan TRAMA_FORMATOS_REPO o TRAMA_FORMATOS_TOKEN.")
    repo = settings.formatos_repo
    ahora = now_iso()
    anterior = _fila_estado(db)
    cabeceras = {"Authorization": f"Bearer {settings.formatos_token}", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "trama"}
    with httpx.Client(base_url=settings.formatos_api_base, headers=cabeceras, timeout=60, transport=transport, follow_redirects=True) as http:
        commit = _pedir(http, f"/repos/{repo}/commits/{settings.formatos_rama}", "application/vnd.github.sha").text.strip()
        if not _SHA.match(commit):
            raise FormatosError("GitHub no devolvió un commit válido")
        if commit == anterior["commit_sha"] and not force:
            _anotar(db, checked_at=ahora, error=None)
            return {"status": "sin_cambios", "commit": commit}

        crudo = _pedir(http, f"/repos/{repo}/contents/catalogo.json", "application/vnd.github.raw+json", {"ref": commit}).content
        if len(crudo) > CATALOGO_MAX_BYTES:
            raise FormatosError("catalogo.json es demasiado grande")
        try:
            catalogo = json.loads(crudo)
        except ValueError:
            raise FormatosError("catalogo.json no es JSON válido") from None
        version = catalogo.get("version") if isinstance(catalogo, dict) else None
        if version not in VERSIONES:
            aviso = f"El catálogo publicado usa la versión {version} del esquema y esta TRAMA solo conoce la {', '.join(str(v) for v in sorted(VERSIONES))}. Se conserva la copia anterior."
            _anotar(db, checked_at=ahora, error=None, aviso=aviso)
            return {"status": "version_desconocida", "commit": commit, "version": version}
        listas = _validar(catalogo)

        arbol = _pedir(http, f"/repos/{repo}/git/trees/{commit}", "application/vnd.github+json", {"recursive": "1"}).json()
        blobs = {e["path"]: e for e in arbol.get("tree", []) if e.get("type") == "blob" and isinstance(e.get("path"), str) and e["path"].startswith("ejemplos/")}
        necesarias: dict[str, None] = {}
        for tipo, items in listas.items():
            for item in items:
                for ruta in _rutas_de(tipo, item):
                    necesarias[ruta] = None
        tengo = {r["path"]: dict(r) for r in db.query("SELECT * FROM formatos_media")}
        carpeta = settings.formatos_dir
        carpeta.mkdir(parents=True, exist_ok=True)
        media: list[tuple[str, str, int, str]] = []
        bajadas = omitidas = 0
        for ruta in necesarias:
            blob = blobs.get(ruta)
            sha = (blob or {}).get("sha", "")
            size = int((blob or {}).get("size") or 0)
            if blob is None or not _SHA.match(sha) or size > MEDIA_MAX_BYTES:
                omitidas += 1
                continue
            archivo = sha + Path(ruta).suffix.lower()
            destino = carpeta / archivo
            if not (tengo.get(ruta, {}).get("sha") == sha and destino.is_file()):
                datos = _pedir(http, f"/repos/{repo}/contents/{ruta}", "application/vnd.github.raw+json", {"ref": commit}).content
                if hashlib.sha1(b"blob %d\0" % len(datos) + datos).hexdigest() != sha and len(sha) == 40:
                    raise FormatosError(f"El archivo {ruta} llegó dañado")
                tmp = carpeta / (archivo + ".tmp")
                tmp.write_bytes(datos)
                os.replace(tmp, destino)
                bajadas += 1
            media.append((ruta, sha, size, archivo))

    with db.tx() as conn:
        conn.execute("DELETE FROM formatos_items")
        for tipo, items in listas.items():
            conn.executemany(
                "INSERT INTO formatos_items(tipo, slug, posicion, datos) VALUES (?, ?, ?, ?)",
                [(tipo, item["slug"], i, json.dumps(item, ensure_ascii=False)) for i, item in enumerate(items)],
            )
        conn.execute("DELETE FROM formatos_media")
        conn.executemany("INSERT INTO formatos_media(path, sha, size, file) VALUES (?, ?, ?, ?)", media)
        conn.execute(
            "UPDATE formatos_estado SET commit_sha = ?, generado = ?, version = ?, synced_at = ?, checked_at = ?, error = NULL, aviso = NULL WHERE id = 1",
            (commit, str(catalogo.get("generado") or ""), version, ahora, ahora),
        )
    vivos = {m[3] for m in media}
    for f in carpeta.iterdir():
        if f.is_file() and f.name not in vivos:
            f.unlink(missing_ok=True)
    return {"status": "actualizado", "commit": commit, "fichas": len(listas["ficha"]), "pieles": len(listas["piel"]),
            "animaciones": len(listas["animacion"]), "archivos_bajados": bajadas, "archivos_omitidos": omitidas}


def run(db: Database, settings: Settings, transport=None, force: bool = False) -> dict:
    try:
        return sync(db, settings, transport, force)
    except Exception as exc:
        mensaje = str(exc) if isinstance(exc, FormatosError) else f"Error inesperado al sincronizar ({exc.__class__.__name__})"
        _anotar(db, checked_at=now_iso(), error=mensaje)
        raise FormatosError(mensaje) from None


def enqueue(db: Database, force: bool = False) -> str:
    with db.tx() as conn:
        pendiente = conn.execute("SELECT id FROM jobs WHERE kind = 'formatos_sync' AND status IN ('queued','running')").fetchone()
        if pendiente:
            return pendiente["id"]
        job_id = new_id("job")
        conn.execute(
            "INSERT INTO jobs(id, kind, status, payload, created_at, max_attempts) VALUES (?, 'formatos_sync', 'queued', ?, ?, 1)",
            (job_id, json.dumps({"force": force}), now_iso()),
        )
    return job_id


def due(db: Database, settings: Settings, ahora: datetime | None = None) -> bool:
    if not settings.formatos_configured:
        return False
    if db.one("SELECT 1 FROM jobs WHERE kind = 'formatos_sync' AND status IN ('queued','running')"):
        return False
    fila = _fila_estado(db)
    if not fila["checked_at"]:
        return True
    ahora = ahora or datetime.now(timezone.utc)
    return ahora - datetime.fromisoformat(fila["checked_at"]) >= (CADA_TRAS_ERROR if fila["error"] else CADA)


def estado(db: Database, settings: Settings) -> dict:
    fila = _fila_estado(db)
    job = db.one("SELECT status FROM jobs WHERE kind = 'formatos_sync' AND status IN ('queued','running') LIMIT 1")
    return {
        "configured": settings.formatos_configured,
        "commit": fila["commit_sha"],
        "generado": fila["generado"],
        "version": fila["version"],
        "synced_at": fila["synced_at"],
        "checked_at": fila["checked_at"],
        "error": fila["error"],
        "aviso": fila["aviso"],
        "syncing": bool(job),
    }


def listado(db: Database, settings: Settings) -> dict:
    media = {r["path"]: r["sha"] for r in db.query("SELECT path, sha FROM formatos_media")}

    def url(ruta) -> str | None:
        return f"/api/formatos/media/{ruta}?v={media[ruta][:10]}" if isinstance(ruta, str) and ruta in media else None

    out: dict[str, list[dict]] = {"ficha": [], "piel": [], "animacion": []}
    for r in db.query("SELECT tipo, datos FROM formatos_items ORDER BY tipo, posicion"):
        d = loads(r["datos"], {})
        if r["tipo"] == "ficha":
            ejemplo = d.pop("ejemplo", None)
            miniaturas = [u for u in (url(p) for p in (ejemplo if isinstance(ejemplo, list) else [])) if u]
            muestra = d.pop("muestra", None)
            muestra_url = url(muestra) if isinstance(muestra, str) and Path(muestra).suffix.lower() in CLIP_EXT else None
            galeria = d.pop("galeria_externa", None)
            d["miniaturas"] = miniaturas
            d["muestra_url"] = muestra_url
            d["galeria_externa"] = galeria if isinstance(galeria, str) and galeria.startswith("https://") else None
            d["probada"] = d.get("estado") in ESTADOS_PROBADOS and bool(miniaturas or muestra_url)
        else:
            d["miniatura_url"] = url(d.pop("miniatura", None))
        out[r["tipo"]].append(d)
    return {"estado": estado(db, settings), "fichas": out["ficha"], "pieles": out["piel"], "animaciones": out["animacion"]}


def media_path(db: Database, settings: Settings, ruta: str) -> tuple[Path, str] | None:
    fila = db.one("SELECT file FROM formatos_media WHERE path = ?", (ruta,))
    if fila is None:
        return None
    archivo = settings.formatos_dir / fila["file"]
    if not archivo.is_file():
        return None
    return archivo, MIME.get(archivo.suffix.lower(), "application/octet-stream")
