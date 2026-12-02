# Especificación de la API CMS EduControl

**ENTREGABLE 1 DE 3 | API REST | Panel React + MongoDB**  
**Especificación API-first del proyecto EduControl Blog**

---

## 1. Contexto y objetivo general

- **Servicio:** API CMS del Blog EduControl. Es el backend del panel editorial React y la fuente de artículos para Astro.
- **Objetivo:** Permitir a la administradora crear, consultar, editar, publicar y archivar artículos; organizar categorías, etiquetas, tipos de publicación e imágenes; entregar contenido público a Astro.
- **Alcance:** Incluye autenticación del panel y capacidades editoriales avanzadas: historial y restauración de versiones, publicación programada, vista previa privada y monitor de estado de compilación/despliegue con reintento. No mide visitas ni compila el sitio directamente.
- **Flujo:** La administradora opera el panel React. El panel llama al backend REST; el backend valida y persiste en MongoDB. Al publicar, el CMS congela un snapshot inmutable y solicita la generación estática a la API Generadora. Astro consulta únicamente contenido publicado.
- **Arquitectura:** REST/HTTPS + JSON UTF-8. Capas `Controller`, `Service`, `Repository` y `Model/Schemas` en Node.js + TypeScript + Express + Mongoose. Base de datos MongoDB independiente para contenido CMS. Puerto local propuesto: `8080`.
- **Reglas operativas:** Timeout de 10 s. Mutaciones idempotentes con encabezado `Idempotency-Key` vigente durante 24 horas cuando aplique. El worker del CMS procesa publicaciones programadas de forma atómica.

---

## 2. Glosario de sustantivos del dominio

| Entidad | Definición en este contexto | ID |
| --- | --- | --- |
| Usuario | Persona autorizada que inicia sesión y utiliza el panel para administrar el contenido editorial. | `user_id` |
| Artículo | Unidad principal de contenido del blog. Incluye título, slug, resumen, cuerpo, tipo de publicación, estado editorial, autoría y relaciones con categorías, etiquetas e imágenes. | `article_id` |
| Borrador | Artículo guardado para edición que aún no está disponible para los lectores ni para las rutas públicas de Astro. | `article_id` |
| Publicación | Artículo cuyo contenido fue validado y marcado como visible para el blog; congela un snapshot e inicia una solicitud de generación estática. | `article_id` |
| Estado editorial | Situación del ciclo de vida del artículo: `draft`, `scheduled`, `published` o `archived`. Determina qué operaciones y consultas están permitidas. | `status` |
| Tipo de publicación | Clasificación editorial del formato del artículo (`bitacora`, `guia`, `avance`, `reflexion`, `articulo`). | `post_type` |
| Contenido | Cuerpo textual y estructurado de un artículo, almacenado como Markdown serializable que Astro puede representar. | `content` |
| Categoría | Clasificación temática que agrupa artículos y permite filtrar la lista de publicaciones del blog. | `category_id` |
| Etiqueta | Palabra clave que describe un tema específico y puede asociarse a distintos artículos. | `tag_id` |
| Taxonomía | Conjunto de categorías y etiquetas usado para clasificar y localizar publicaciones. | `taxonomy_id` |
| Medio | Imagen o archivo asociado al artículo. Incluye ubicación, formato, tamaño, texto alternativo y, opcionalmente, pie de imagen. | `media_id` |
| Autor | Usuario responsable de crear o actualizar una publicación; se registra en los datos editoriales y en el historial. | `author_id` |
| Revisión | Copia inmutable del contenido y metadatos de un artículo en una versión determinada. Permite consultar cambios o restaurar una versión anterior. | `revision_id` |
| Programación | Registro que indica cuándo debe cambiar un borrador al estado publicado; un worker procesa la tarea en la fecha definida. | `schedule_id` |
| Vista previa | Enlace privado, temporal y revocable que permite revisar un borrador antes de publicarlo. | `preview_id` |
| Snapshot | Representación congelada de una versión publicada que se entrega a la API Generadora para crear el sitio. | `snapshot_id` |
| Clave de idempotencia | Valor enviado con una mutación para reconocer reintentos de la misma operación y evitar artículos o tareas duplicadas. | `idempotency_key` |

---

## 3. Modelo de datos e invariantes

### Invariantes de Usuario
- `email` normalizado en minúsculas y único en la colección.
- `password_hash` almacenado con algoritmo seguro (nunca contraseña en claro).
- `role` pertenece a `{editor, publisher, admin}`.

### Invariantes de Artículo
- `article_id` único; `slug` único entre artículos no archivados (`status != archived`).
- `status` ∈ `{draft, scheduled, published, archived}`. Solo `published` aparece en endpoints públicos.
- Cada edición incrementa `version` y genera una revisión inmutable.
- Control de concurrencia optimista mediante `expected_version`.

### Invariantes de Categoría
- `category_id` y `slug` únicos; `name` obligatorio.

### Invariantes de Etiqueta
- `tag_id` y `slug` únicos; `name` obligatorio.

### Invariantes de Medio
- Tipo MIME (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) y tamaño dentro de límites configurados; `alt_text` obligatorio para imágenes.

### Invariantes de Revisión
- Inmutable y ligada a `article_id`; restaurar crea una versión nueva incremental, nunca sobrescribe el historial.

### Invariantes de Programación
- `publish_at` en el futuro y almacenado en UTC; el worker publica una sola vez de forma atómica aun si se reintenta.

### Invariantes de Vista previa
- Token aleatorio de alta entropía almacenado como hash SHA-256; caduca en `expires_at` (UTC), puede revocarse y lleva directiva `noindex`.

### Invariantes de Snapshot
- Representa una versión exacta congelada al publicar; es inmutable y posee `checksum_sha256`.

---

## 4. Diccionario de tipos de datos

| Campo | Tipo | Formato o regla | Ejemplo |
| --- | --- | --- | --- |
| `article_id` | `string` | Identificador único | `"art_101"` |
| `title` | `string` | 1–200 caracteres | `"Introducción a EduControl"` |
| `slug` | `string` | Minúsculas, guiones, único activo | `"introduccion-educontrol"` |
| `post_type` | `enum string` | `bitacora\|guia\|avance\|reflexion\|articulo` | `"bitacora"` |
| `content` | `string` | Markdown serializable | `"# EduControl"` |
| `status` | `enum string` | `draft\|scheduled\|published\|archived` | `"published"` |
| `category_ids` | `array<string>` | IDs existentes | `["cat_01"]` |
| `tag_ids` | `array<string>` | IDs existentes | `["tag_01"]` |
| `publish_at` | `datetime ISO-8601` | Zona explícita; persistir en UTC | `"2026-12-01T15:00:00Z"` |
| `version` | `integer` | `>= 1`, creciente | `3` |
| `expected_version` | `integer` | Versión conocida del cliente | `3` |
| `expires_at` | `datetime ISO-8601` | UTC, obligatoria para preview | `"2026-12-01T16:00:00Z"` |

---

## 5. Especificación de endpoints

| # | Ruta | Método | Actor | Reglas principales | Entrada | Salida |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `/api/v1/health` | `GET` | Monitor | 200 si lista; 503 si MongoDB no responde | — | `200 status, service, database, timestamp` |
| 2 | `/api/v1/auth/login` | `POST` | Administradora/editor | 401 credenciales inválidas; límite de intentos | `email, password` | `200 access_token, token_type, expires_in, user` |
| 3 | `/api/v1/articles` | `GET` | Editor autenticado | Paginado máx 100; filtros `status`, `category_id`, `tag_id`, `post_type`, `q` | Query params | `200 items[], page, per_page, total` |
| 4 | `/api/v1/articles` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; 409 slug duplicado; 422 validación | `title, slug?, excerpt?, content, post_type?, category_ids[], tag_ids[], media_ids[]` | `201 article_id, title, slug, status=draft, version, created_at` |
| 5 | `/api/v1/articles/{article_id}` | `GET` | Editor autenticado | 404 si no existe | `article_id` | `200 artículo, relaciones, status, version` |
| 6 | `/api/v1/articles/{article_id}` | `PATCH` | Editor autenticado | `Idempotency-Key` 24 h; 409 `expected_version` obsoleta; guarda revisión previa | `campos editables, expected_version` | `200 artículo actualizado, version, updated_at` |
| 7 | `/api/v1/articles/{article_id}` | `DELETE` | Administrador | `Idempotency-Key` 24 h; borrado lógico a `archived` | `article_id` | `200 article_id, status=archived, deleted_at` |
| 8 | `/api/v1/articles/{article_id}/publish` | `POST` | Editor con permiso `publish` | `Idempotency-Key` 24 h; congela snapshot antes de llamar Generadora; si falla = `retry_pending` | `expected_version` | `202 article_id, status=published, snapshot_id, generation_status, generation_id?` |
| 9 | `/api/v1/articles/{article_id}/schedule` | `POST` | Editor con permiso `publish` | `Idempotency-Key` 24 h; `publish_at` futura UTC | `publish_at, expected_version` | `202 article_id, status=scheduled, schedule_id, publish_at` |
| 10 | `/api/v1/articles/{article_id}/preview` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; token aleatorio revocable; `noindex` | `expires_in?` | `201 preview_id, preview_url, token, expires_at` |
| 11 | `/api/v1/previews/{token}` | `GET` | Portador vigente | 404 si inválido, revocado o vencido | `token` | `200 contenido y metadatos de preview` |
| 12 | `/api/v1/articles/{article_id}/revisions` | `GET` | Editor autenticado | Paginado, más reciente primero | `page?, per_page?` | `200 items[{revision_id,version,author_id,created_at}], total` |
| 13 | `/api/v1/articles/{article_id}/revisions/{revision_id}/restore` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; crea versión nueva sin borrar historial; 409 versión obsoleta | `expected_version` | `201 artículo restaurado, nueva version, revision_id` |
| 14 | `/api/v1/categories` | `GET` | Editor o Astro | Categorías activas con conteo de artículos | `page?, per_page?, include_empty?` | `200 items[{category_id,name,slug,description,article_count}], total` |
| 15 | `/api/v1/categories` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; 409 slug duplicado; 422 nombre vacío | `name, slug?, description?` | `201 category_id, name, slug` |
| 16 | `/api/v1/tags` | `GET` | Editor o Astro | Paginación y búsqueda | `page?, per_page?, q?` | `200 items[{tag_id,name,slug}], total` |
| 17 | `/api/v1/tags` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; 409 slug duplicado; 422 nombre vacío | `name, slug?` | `201 tag_id, name, slug` |
| 18 | `/api/v1/media` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; valida tamaño/MIME; `alt_text` obligatorio en imágenes | `multipart file, alt_text, caption?` | `201 media_id, url, mime_type, size_bytes` |
| 19 | `/api/v1/public/articles` | `GET` | Astro / Público | Solo `published`; paginación y filtros; cacheable | `page?, per_page?, category_id?, tag_id?, updated_since?` | `200 items[], page, per_page, total` |
| 20 | `/api/v1/public/articles/{slug}` | `GET` | Astro / Público | Solo `published`; 404 si no existe o no es público | `slug` | `200 artículo, categorías, etiquetas y medios` |

Endpoints complementarios del panel y operación:
- `GET /api/v1/media` y `GET /api/v1/media/{media_id}/file` para listar y servir imágenes de la biblioteca multimedia.
- `PATCH /api/v1/categories/{category_id}` y `DELETE /api/v1/categories/{category_id}` para editar o desactivar categorías desde el panel.
- `DELETE /api/v1/articles/{article_id}/preview/{preview_id}` para revocar enlaces privados.
- `POST /api/v1/internal/process-scheduled` para disparar la publicación de artículos programados vencidos.
- `GET /api/v1/generations` y `POST /api/v1/generations/{generation_id}/retry` (proxy autenticado hacia la API Generadora) para monitorear y reintentar compilaciones desde el panel sin exponer secretos al navegador.
- `GET /api/v1/admin/metrics/*` (proxy autenticado hacia la API de Métricas usando `METRICS_ADMIN_API_KEY` solo en servidor).

---

## 6. Tabla de relevo y priorización

Vacíos para pasar de la especificación a la implementación. Prioridad 1: Productoras (Posts); Prioridad 2: Workers/Taskers; Prioridad 3: Frontends (Agents); Prioridad 0: fuera del alcance de esta API.

| Vacío identificado | Obligación que lo impone | Prioridad |
| --- | --- | --- |
| Persistencia y operaciones de artículos, categorías, etiquetas y medios. | La administradora necesita producir y organizar contenido propio; Astro requiere una fuente pública del CMS. | 1 – Productora (Posts) |
| Worker de programación y cola/reintentos de generación. | Las publicaciones futuras y solicitudes de build no deben depender de una petición HTTP abierta. | 2 – Worker/Tasker |
| Conectar panel React con autenticación, editor, historial, monitor de generación y biblioteca. | La administradora requiere interfaz para crear, editar, restaurar, previsualizar y verificar publicación. | 3 – Frontend (Agents) |
| Registrar visitas o ejecutar compilaciones estáticas directamente desde esta API. | La medición pertenece a la API de Métricas y el ciclo de compilación/despliegue pertenece a la API Generadora. | 0 – Fuera del alcance |
