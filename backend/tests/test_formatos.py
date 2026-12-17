"""E5: catálogo de formatos. GitHub simulado y fichas inventadas: sin red y sin datos reales."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
from conftest import wait_idle
from fastapi.testclient import TestClient

from trama import formatos
from trama.api import create_app
from trama.auth import hash_password
from trama.config import Settings

REPO = "alguien/catalogo-de-prueba"
TOKEN = "token-de-prueba"


def blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


class GitHubSimulado:
    def __init__(self):
        self.files: dict[str, bytes] = {}
        self.commit = "0" * 40
        self.calls: list[httpx.Request] = []
        self.down = False
        self.corrupt: set[str] = set()

    def publish(self, catalogo: dict, media: dict[str, bytes] | None = None) -> None:
        self.files = {"catalogo.json": json.dumps(catalogo, ensure_ascii=False).encode(), **(media or {})}
        self.commit = hashlib.sha1(repr(sorted(self.files.items())).encode()).hexdigest()

    def paths(self) -> list[str]:
        return [r.url.path for r in self.calls]

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        if self.down:
            raise httpx.ConnectError("sin red", request=request)
        if request.url.host != "github.simulado":
            return httpx.Response(599)
        if request.headers.get("authorization") != f"Bearer {TOKEN}":
            return httpx.Response(401)
        base = f"/repos/{REPO}"
        path = request.url.path
        if path == f"{base}/commits/main":
            return httpx.Response(200, text=self.commit)
        if path == f"{base}/git/trees/{self.commit}":
            tree = [{"path": p, "type": "blob", "sha": blob_sha(d), "size": len(d)} for p, d in self.files.items()]
            return httpx.Response(200, json={"tree": tree, "truncated": False})
        if path.startswith(f"{base}/contents/"):
            name = path[len(f"{base}/contents/"):]
            if name in self.files and request.url.params.get("ref") == self.commit:
                data = self.files[name]
                return httpx.Response(200, content=b"roto" if name in self.corrupt else data)
        return httpx.Response(404)


def catalogo(fichas: list[dict], version: int = 2, pieles=None, animaciones=None) -> dict:
    return {"version": version, "generado": "2026-01-02", "fichas": fichas, "pieles": pieles or [], "animaciones": animaciones or []}


FICHAS = [
    {"slug": "reel-uno", "nombre": "Reel uno", "capa": "flujo", "estado": "Probado", "para_que_sirve": "Prueba", "piezas": ["Explicativo"],
     "ejemplo": ["ejemplos/reel-uno.jpg"], "muestra": "ejemplos/reel-uno.mp4", "notas": "- nota de prueba"},
    {"slug": "sin-probar", "nombre": "Sin probar", "capa": "estilo", "estado": "Instalado sin probar", "para_que_sirve": "Prueba",
     "ejemplo": ["ejemplos/sin-probar.jpg"]},
    {"slug": "probado-sin-ejemplo", "nombre": "Probado sin ejemplo", "capa": "bloque", "estado": "En uso", "para_que_sirve": "Prueba"},
    {"slug": "de-terceros", "nombre": "De terceros", "capa": "estilo", "estado": "Probado", "para_que_sirve": "Prueba",
     "galeria_externa": "https://galeria.externa.example/estilos/", "ejemplo": ["ejemplos/../secreto.jpg", "/etc/passwd"]},
    {"slug": "enlace-inseguro", "nombre": "Enlace inseguro", "capa": "estilo", "estado": "Probado", "para_que_sirve": "Prueba",
     "galeria_externa": "http://inseguro.example/"},
]
MEDIA = {"ejemplos/reel-uno.jpg": b"jpg-uno", "ejemplos/reel-uno.mp4": b"mp4-uno" * 40, "ejemplos/sin-probar.jpg": b"jpg-dos",
         "ejemplos/no-citado.jpg": b"nadie lo pide", "secreto.jpg": b"fuera de ejemplos"}


def make(tmp_path: Path, gh: GitHubSimulado, configured: bool = True, **extra):
    settings = Settings(
        data_dir=tmp_path / "datos", allowed_roots=[], workers=1,
        formatos_repo=REPO if configured else None, formatos_token=TOKEN if configured else None,
        formatos_api_base="https://github.simulado", **extra,
    )
    app = create_app(settings, start_worker=True, formatos_transport=httpx.MockTransport(gh))
    client = TestClient(app)
    client.__enter__()
    return client, settings, app.state.trama


def first_pass(client: TestClient) -> None:
    """La primera pasada la encola el worker solo al quedarse ocioso: se espera a que termine."""
    import time

    deadline = time.time() + 30
    while time.time() < deadline:
        if client.get("/api/formatos").json()["estado"]["checked_at"]:
            return wait_idle(client)
        time.sleep(0.1)
    raise AssertionError("La pasada automática no llegó")


@pytest.fixture
def gh():
    g = GitHubSimulado()
    g.publish(catalogo(FICHAS, pieles=[{"slug": "piel-a", "nombre": "Piel A", "estado": "Probado", "miniatura": "ejemplos/reel-uno.jpg"}],
                       animaciones=[{"slug": "anim-a", "nombre": "Anim A", "descripcion": "x", "miniatura": "ejemplos/falta.jpg"}]), MEDIA)
    return g


@pytest.fixture
def app(tmp_path, gh):
    client, settings, state = make(tmp_path, gh)
    yield client, settings, state
    client.__exit__(None, None, None)
    state.db.close()


def by_slug(data: dict) -> dict:
    return {f["slug"]: f for f in data["fichas"]}


def test_first_pass_runs_alone_and_mirrors_only_what_the_catalog_cites(app, gh):
    client, settings, _ = app
    first_pass(client)
    data = client.get("/api/formatos").json()
    assert data["estado"]["configured"] and data["estado"]["commit"] == gh.commit and data["estado"]["generado"] == "2026-01-02"
    assert data["estado"]["error"] is None and data["estado"]["synced_at"]
    f = by_slug(data)
    assert list(f) == [x["slug"] for x in FICHAS]
    assert f["reel-uno"]["notas"] == "- nota de prueba"
    thumb = client.get(f["reel-uno"]["miniaturas"][0])
    assert thumb.status_code == 200 and thumb.content == b"jpg-uno" and thumb.headers["content-type"] == "image/jpeg"
    clip = client.get(f["reel-uno"]["muestra_url"], headers={"Range": "bytes=0-9"})
    assert clip.status_code == 206 and clip.content == MEDIA["ejemplos/reel-uno.mp4"][:10] and clip.headers["content-type"] == "video/mp4"
    assert data["pieles"][0]["miniatura_url"] and data["animaciones"][0]["miniatura_url"] is None
    # Solo baja lo citado y bajo ejemplos/; nada fuera, nada no citado.
    stored = sorted(p.name for p in settings.formatos_dir.iterdir())
    assert len(stored) == 3
    assert not any("secreto" in p or "no-citado" in p or "passwd" in p for p in gh.paths())
    assert f["de-terceros"]["miniaturas"] == []
    assert client.get("/api/formatos/media/ejemplos/no-citado.jpg").status_code == 404
    assert client.get("/api/formatos/media/ejemplos/../catalogo.sqlite").status_code == 404


def test_default_view_is_only_what_is_proven_and_has_an_example(app):
    client, _, _ = app
    first_pass(client)
    f = by_slug(client.get("/api/formatos").json())
    assert f["reel-uno"]["probada"] is True
    assert f["sin-probar"]["probada"] is False           # tiene ejemplo pero no está probada
    assert f["probado-sin-ejemplo"]["probada"] is False  # probada pero sin nada que enseñar


def test_external_gallery_is_a_link_and_is_never_fetched(app, gh):
    client, _, _ = app
    first_pass(client)
    f = by_slug(client.get("/api/formatos").json())
    assert f["de-terceros"]["galeria_externa"] == "https://galeria.externa.example/estilos/"
    assert f["enlace-inseguro"]["galeria_externa"] is None
    assert {r.url.host for r in gh.calls} == {"github.simulado"}


def test_unchanged_commit_costs_one_request_and_changes_replace_the_copy(app, gh):
    client, settings, state = app
    first_pass(client)
    before = len(gh.calls)
    assert client.post("/api/formatos/sync").status_code == 202
    wait_idle(client)
    assert len(gh.calls) == before + 1 and gh.calls[-1].url.path.endswith("/commits/main")

    nuevas = [dict(FICHAS[0], nombre="Reel uno v2", muestra=None)]
    gh.publish(catalogo(nuevas), {"ejemplos/reel-uno.jpg": b"jpg-uno-cambiado"})
    before = len(gh.calls)
    client.post("/api/formatos/sync")
    wait_idle(client)
    data = client.get("/api/formatos").json()
    assert [x["slug"] for x in data["fichas"]] == ["reel-uno"] and data["fichas"][0]["nombre"] == "Reel uno v2"
    assert data["pieles"] == [] and data["estado"]["commit"] == gh.commit
    assert client.get(data["fichas"][0]["miniaturas"][0]).content == b"jpg-uno-cambiado"
    assert [p.name for p in settings.formatos_dir.iterdir()] == [blob_sha(b"jpg-uno-cambiado") + ".jpg"]
    assert sum(1 for r in gh.calls[before:] if "/contents/ejemplos/" in r.url.path) == 1


def test_unknown_schema_version_keeps_the_previous_copy_and_warns(app, gh):
    client, _, _ = app
    first_pass(client)
    good = gh.commit
    gh.publish(catalogo([{"slug": "futura", "nombre": "Futura"}], version=99))
    client.post("/api/formatos/sync")
    wait_idle(client)
    data = client.get("/api/formatos").json()
    assert data["estado"]["commit"] == good and "99" in data["estado"]["aviso"] and data["estado"]["error"] is None
    assert len(data["fichas"]) == len(FICHAS)
    gh.publish(catalogo(FICHAS[:2]), MEDIA)
    client.post("/api/formatos/sync")
    wait_idle(client)
    data = client.get("/api/formatos").json()
    assert data["estado"]["aviso"] is None and len(data["fichas"]) == 2


def test_failures_keep_the_last_good_copy_and_say_since_when(app, gh):
    client, settings, state = app
    first_pass(client)
    good = client.get("/api/formatos").json()
    gh.publish(catalogo(FICHAS[:1]), MEDIA)

    gh.down = True
    client.post("/api/formatos/sync")
    wait_idle(client)
    data = client.get("/api/formatos").json()
    assert "Sin conexión" in data["estado"]["error"] and TOKEN not in data["estado"]["error"]
    assert data["estado"]["synced_at"] == good["estado"]["synced_at"] and data["fichas"] == good["fichas"]
    assert client.get(good["fichas"][0]["miniaturas"][0]).status_code == 200

    gh.down = False
    gh.corrupt = {"ejemplos/reel-uno.jpg"}
    gh.publish(catalogo(FICHAS[:1]), {**MEDIA, "ejemplos/reel-uno.jpg": b"otro"})
    client.post("/api/formatos/sync")
    wait_idle(client)
    data = client.get("/api/formatos").json()
    assert "dañado" in data["estado"]["error"] and data["estado"]["commit"] == good["estado"]["commit"] and data["fichas"] == good["fichas"]

    gh.corrupt = set()
    settings.formatos_token = "caducado"
    client.post("/api/formatos/sync")
    wait_idle(client)
    assert "401" in client.get("/api/formatos").json()["estado"]["error"]

    # Tras un fallo se reintenta a la hora; tras una pasada buena, al día siguiente.
    now = datetime.now(timezone.utc)
    assert not formatos.due(state.db, settings, now + timedelta(minutes=30))
    assert formatos.due(state.db, settings, now + timedelta(minutes=61))
    settings.formatos_token = TOKEN
    client.post("/api/formatos/sync")
    wait_idle(client)
    assert client.get("/api/formatos").json()["estado"]["error"] is None
    now = datetime.now(timezone.utc)
    assert not formatos.due(state.db, settings, now + timedelta(hours=23))
    assert formatos.due(state.db, settings, now + timedelta(hours=24, minutes=1))


def test_without_configuration_the_last_copy_survives_a_restart(tmp_path, gh):
    client, settings, state = make(tmp_path, gh)
    first_pass(client)
    n = len(client.get("/api/formatos").json()["fichas"])
    client.__exit__(None, None, None)
    state.db.close()

    calls = len(gh.calls)
    client, settings, state = make(tmp_path, gh, configured=False)
    try:
        wait_idle(client)
        data = client.get("/api/formatos").json()
        assert data["estado"]["configured"] is False and len(data["fichas"]) == n == len(FICHAS)
        assert client.get(by_slug(data)["reel-uno"]["miniaturas"][0]).status_code == 200
        assert client.post("/api/formatos/sync").status_code == 409
        assert len(gh.calls) == calls
    finally:
        client.__exit__(None, None, None)
        state.db.close()


def test_catalog_and_its_media_require_login(tmp_path, gh):
    client, settings, state = make(tmp_path, gh, auth_mode="password", password_hash=hash_password("clave-muy-secreta"))
    try:
        for path in ("/api/formatos", "/api/formatos/media/ejemplos/reel-uno.jpg"):
            assert client.get(path).status_code == 401, path
        assert client.post("/api/formatos/sync").status_code == 401
        assert client.post("/api/auth/login", json={"password": "clave-muy-secreta"}).status_code == 200
        first_pass(client)
        assert client.get("/api/formatos/media/ejemplos/reel-uno.jpg").status_code == 200
    finally:
        client.__exit__(None, None, None)
        state.db.close()
