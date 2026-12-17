# ADR-004 — Catálogo de formatos (E5)

Fecha: 2026-12-17. Estado: aceptado para construir en local; despliegue pendiente de encargo.

## Contexto
TRAMA cataloga recursos con archivo. El propietario mantiene además, en un repositorio privado de GitHub, un catálogo de formatos de producción (fichas con estado, motor, coste, notas y ejemplos). Ese repositorio genera un `catalogo.json` y guarda miniaturas y clips cortos en `ejemplos/`. Se quiere consultar ese catálogo desde TRAMA, en cualquier equipo, sin editarlo aquí.

## Decisiones
1. **Espejo de solo lectura.** TRAMA copia el catálogo y lo muestra; no hay edición. La fuente de verdad es el repositorio privado.
2. **Contrato: `catalogo.json`.** Campos `version`, `generado`, `fichas`, `pieles`, `animaciones`. TRAMA solo conoce la versión 2 (`formatos.VERSIONES`). Con otra versión conserva la copia anterior y avisa.
3. **Lectura por la API REST de GitHub con httpx** (ya es dependencia; sin librerías nuevas):
   - `GET /repos/{repo}/commits/{rama}` con `Accept: application/vnd.github.sha` → si el commit no cambió, no se hace nada más;
   - `GET /repos/{repo}/contents/catalogo.json?ref={commit}` en crudo;
   - `GET /repos/{repo}/git/trees/{commit}?recursive=1` → huella (sha del blob) y tamaño de cada archivo de `ejemplos/`;
   - `GET /repos/{repo}/contents/{ruta}?ref={commit}` en crudo, solo para los archivos citados en el JSON que sean nuevos o hayan cambiado.
4. **Configuración por entorno**, nada en el código: `TRAMA_FORMATOS_REPO` (`propietario/nombre`), `TRAMA_FORMATOS_TOKEN` (grano fino, solo lectura de contenidos de ese repositorio), `TRAMA_FORMATOS_RAMA` (por defecto `main`) y `TRAMA_FORMATOS_API_BASE` (para pruebas). Sin repo o sin token la sección dice «no configurado» y sigue enseñando la última copia.
5. **Sincronización como trabajo de la cola** (`formatos_sync`, uno a la vez, sin reintento automático). Se encola con el botón «Actualizar» y, sola, cuando han pasado 24 h desde la última comprobación (1 h si la última falló). La comprobación la hace el worker cuando está ocioso, como mucho cada 10 min; no hace falta cron.
6. **Sustitución atómica.** Los archivos se guardan por huella en `<datos>/formatos/media/`; la base (migración 0016) se cambia en una sola transacción al final. Si algo falla antes, queda la copia anterior y el error se enseña con la fecha de la última copia buena.
7. **Archivos resueltos por ruta conocida.** `GET /api/formatos/media/{ruta}` busca la ruta en la tabla; nunca abre una ruta del cliente. Solo se aceptan rutas bajo `ejemplos/`, con extensión de imagen o clip, y de hasta 5 MB.
8. **Enlaces externos.** El campo `galeria_externa` se entrega tal cual si es `https` y la interfaz lo abre en otra pestaña. TRAMA nunca pide esa dirección.
9. **«Probada».** El backend marca cada ficha como `probada` si su estado es «En uso» o «Probado» y tiene miniatura o clip. La interfaz abre enseñando solo esas.
10. **Filtros y búsqueda en el navegador.** El catálogo son unos cientos de fichas: se entrega entero en una respuesta y se filtra en el cliente.

## Privacidad del repositorio
El código es genérico. El nombre del repositorio y el token van por configuración; las pruebas usan un GitHub simulado y fichas inventadas. Ni fichas, ni miniaturas, ni el token entran en este repositorio.

## Vuelta atrás
Quitar `TRAMA_FORMATOS_REPO` deja la sección como «no configurado». Para retirarla del todo: borrar las tablas `formatos_*` y la carpeta `<datos>/formatos/`. Packs y recursos no se tocan.

## Fuera de alcance
Editar fichas, recetas del catálogo, enlazar fichas con packs y que otros sistemas consulten esta copia.
