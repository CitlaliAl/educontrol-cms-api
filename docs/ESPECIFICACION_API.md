# Especificación de la API CMS EduControl

**ENTREGABLE 1 DE 3 | API REST | Panel React + MongoDB**  
**Especificación API-first del proyecto EduControl Blog**

---

## 1. Contexto y objetivo general

- **Servicio:** API CMS del Blog EduControl (`educontrol-cms-api`). Es el backend del panel editorial React y la fuente de artículos publicados para Astro.
- **Objetivo:** Permitir a la administradora crear, consultar, editar, publicar, programar y archivar artículos; organizar categorías, etiquetas, tipos de publicación e imágenes; entregar contenido público cacheable a Astro y ofrecer al panel editorial un monitor de compilaciones y acceso seguro a reportes analíticos.
- **Alcance:** Incluye autenticación del panel mediante JWT, gestión editorial completa y capacidades avanzadas: historial y restauración de revisiones, publicación programada, vista previa privada revocable, biblioteca multimedia persistente en MongoDB, monitor/reintento de generación estática y proxy autenticado de métricas. No registra visitas directamente ni compila archivos estáticos dentro del mismo servicio.
- **Flujo:** La administradora opera el panel React (`/admin`). El panel llama a la API CMS mediante REST/HTTPS; el backend valida reglas e invariantes y persiste en MongoDB. Al publicar (o al vencer una publicación programada), el CMS congela un snapshot inmutable con checksum SHA-256 y solicita la generación estática a la API Generadora. Astro consulta únicamente artículos con estado `published`.
- **Arquitectura:** REST/HTTPS + JSON UTF-8. Arquitectura en capas: `Controller`, `Service`, `Repository`, `Model/Schemas`, `Middlewares` y `Workers` (`scheduleWorker`), implementada en Node.js + TypeScript + Express + Mongoose con base MongoDB independiente (`educontrol_cms`).
  - Puerto local propuesto: `8080` (frontend Astro + panel React en `4321`).
  - Entorno desplegado: Vercel Serverless (`https://educontrol-cms-api.vercel.app`) con CORS habilitado para el dominio del frontend.
- **Reglas operativas:** Timeout de 10 s. Mutaciones idempotentes mediante encabezado `Idempotency-Key` con vigencia de 24 horas (índice TTL en MongoDB). El worker de programación procesa publicaciones futuras de forma atómica tanto en ejecución periódica local como en invocación bajo demanda/cron.

---

## 2. Glosario de sustantivos del dominio

| Entidad | Definición en este contexto | ID |
| --- | --- | --- |
| Usuario | Persona autorizada que inicia sesión y utiliza el panel para administrar el contenido editorial. | `user_id` |
| Artículo | Unidad principal de contenido del blog. Incluye título, slug, resumen, cuerpo, tipo de publicación, estado editorial, autoría, tiempo de lectura y relaciones con categorías, etiquetas e imágenes. | `article_id` |
| Borrador | Artículo guardado para edición que aún no está disponible para los lectores ni para las rutas públicas de Astro. | `article_id` |
| Publicación | Artículo cuyo contenido fue validado y marcado como visible para el blog; congela un snapshot e inicia una solicitud de generación estática. | `article_id` |
| Estado editorial | Situación del ciclo de vida del artículo: `draft`, `scheduled`, `published` o `archived`. Determina qué operaciones y consultas están permitidas. | `status` |
| Tipo de publicación | Clasificación editorial del formato del artículo: `bitacora`, `guia`, `avance`, `reflexion` o `articulo`. | `post_type` |
| Contenido | Cuerpo textual y estructurado de un artículo, almacenado como Markdown serializable que Astro puede representar. | `content` |
| Categoría | Clasificación temática que agrupa artículos y permite filtrar la lista de publicaciones del blog. | `category_id` |
| Etiqueta | Palabra clave que describe un tema específico y puede asociarse a distintos artículos. | `tag_id` |
| Taxonomía | Conjunto de categorías y etiquetas usado para clasificar y localizar publicaciones. | `taxonomy_id` |
| Medio | Imagen o archivo asociado al artículo almacenado con su binario y metadatos (nombre, MIME, tamaño, `alt_text` y pie de imagen). | `media_id` |
| Autor | Usuario responsable de crear o actualizar una publicación; se registra en los datos editoriales y en el historial. | `author_id` |
| Revisión | Copia inmutable del contenido y metadatos de un artículo en una versión determinada. Permite consultar cambios o restaurar una versión anterior. | `revision_id` |
| Programación | Registro que indica cuándo debe cambiar un artículo al estado publicado; un worker procesa la tarea en la fecha definida. | `schedule_id` |
| Vista previa | Enlace privado, temporal y revocable que permite revisar un borrador antes de publicarlo. | `preview_id` |
| Snapshot | Representación congelada de una versión publicada que se entrega a la API Generadora para crear el sitio estático. | `snapshot_id` |
| Clave de idempotencia | Valor enviado en `Idempotency-Key` para reconocer reintentos de la misma operación durante 24 horas y evitar duplicados. | `idempotency_key` |

---

## 3. Modelo de datos e invariantes

### Invariantes de Usuario
- `email` normalizado en minúsculas y único en la colección.
- `password_hash` almacenado con `bcryptjs` (nunca contraseña en claro).
- `role` ∈ `{editor, publisher, admin}`.

### Invariantes de Artículo
- `article_id` único; `slug` único entre artículos no archivados (`status != archived`) mediante índice parcial único en MongoDB.
- `status` ∈ `{draft, scheduled, published, archived}`. Solo `published` aparece en endpoints públicos.
- `post_type` ∈ `{bitacora, guia, avance, reflexion, articulo}`.
- Cada edición o restauración incrementa `version` y genera una revisión inmutable.
- Control de concurrencia optimista obligatorio mediante `expected_version` en ediciones, publicaciones, programaciones y restauraciones (`409 Conflict` ante desfase).

### Invariantes de Categoría y Etiqueta
- `category_id`, `tag_id` y sus respectivos `slug` son únicos; `name` es obligatorio.
- Las categorías soportan desactivación lógica (`active: false`).

### Invariantes de Medio
- Tipo MIME permitido (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) y tamaño máximo de 4 MB; `alt_text` obligatorio para imágenes.

### Invariantes de Revisión
- Inmutable y ligada a `article_id`; restaurar crea una versión nueva incremental, nunca sobrescribe historial previo.

### Invariantes de Programación
- `publish_at` debe incluir zona horaria explícita, ser futura y persistirse en UTC; el worker reclama cada programación con transición atómica (`pending -> processing -> executed|failed`) para publicar una sola vez.

### Invariantes de Vista previa
- Token aleatorio de alta entropía almacenado como hash SHA-256; caduca en `expires_at` (UTC), puede revocarse explícitamente y entrega encabezados `X-Robots-Tag: noindex, nofollow`.

### Invariantes de Snapshot e Idempotencia
- El snapshot congela la versión exacta publicada con `checksum_sha256`.
- `IdempotencyRecord` expira automáticamente a las 24 horas mediante índice TTL; reutilizar la clave con distinto payload devuelve `409 Conflict`.

---

## 4. Diccionario de tipos de datos

| Campo | Tipo | Formato o regla | Ejemplo |
| --- | --- | --- | --- |
| `article_id` | `string` | Identificador único con prefijo | `"art_a1b2c3d4"` |
| `title` | `string` | 1–200 caracteres | `"Introducción a EduControl"` |
| `slug` | `string` | Minúsculas, guiones, único activo | `"introduccion-educontrol"` |
| `excerpt` | `string` | Resumen opcional hasta 500 caracteres | `"Bitácora del proyecto"` |
| `post_type` | `enum string` | `bitacora\|guia\|avance\|reflexion\|articulo` | `"bitacora"` |
| `content` | `string` | Markdown serializable | `"# EduControl"` |
| `status` | `enum string` | `draft\|scheduled\|published\|archived` | `"published"` |
| `category_ids` | `array<string>` | IDs de categorías existentes | `["cat_01"]` |
| `tag_ids` | `array<string>` | IDs de etiquetas existentes | `["tag_01"]` |
| `media_ids` | `array<string>` | IDs de medios asociados | `["med_01"]` |
| `featured_image_url` | `URL\|null` | URL pública de imagen destacada | `"https://educontrol-cms-api.vercel.app/api/v1/media/med_01/file"` |
| `reading_time_minutes` | `integer` | `>= 1`, calculado por conteo de palabras | `4` |
| `publish_at` | `datetime ISO-8601` | Zona explícita; persistir en UTC | `"2026-12-10T15:00:00Z"` |
| `version` | `integer` | `>= 1`, creciente | `3` |
| `expected_version` | `integer` | Versión conocida por el cliente | `3` |
| `expires_at` | `datetime ISO-8601` | UTC, obligatoria para preview | `"2026-12-03T16:00:00Z"` |
| `generation_status` | `enum string` | `none\|queued\|building\|deploying\|succeeded\|failed\|retry_pending` | `"queued"` |

---

## 5. Especificación de endpoints

| # | Ruta | Método | Actor | Reglas principales | Entrada | Salida |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `/api/v1/health` | `GET` | Monitor | 200 si MongoDB conectada; 503 si no responde | — | `200 status, service, database, environment, timestamp` |
| 2 | `/api/v1/auth/login` | `POST` | Administradora/editor | 401 credenciales inválidas; rate limit por IP | `email, password` | `200 access_token, token_type, expires_in, user` |
| 3 | `/api/v1/auth/me` | `GET` | Usuario autenticado | Requiere Bearer JWT válido | — | `200 user{user_id, email, name, role}` |
| 4 | `/api/v1/articles` | `GET` | Editor autenticado | Paginado máx 100; filtros `status`, `category_id`, `tag_id`, `post_type`, `q` | Query params | `200 items[], page, per_page, total, counts` |
| 5 | `/api/v1/articles` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; 409 slug duplicado; 422 validación | `title, slug?, excerpt?, content, post_type?, category_ids[], tag_ids[], media_ids[], featured_image_url?` | `201 article_id, title, slug, status=draft, post_type, version, created_at` |
| 6 | `/api/v1/articles/{article_id}` | `GET` | Editor autenticado | 404 si no existe | `article_id` | `200 artículo, categorías, etiquetas, medios, status, version` |
| 7 | `/api/v1/articles/{article_id}` | `PATCH` | Editor autenticado | `Idempotency-Key` 24 h; 409 `expected_version` obsoleta; guarda revisión previa | `campos editables, expected_version` | `200 artículo actualizado, version, relaciones` |
| 8 | `/api/v1/articles/{article_id}` | `DELETE` | Administrador | `Idempotency-Key` 24 h; borrado lógico a `archived` | `article_id` | `200 article_id, status=archived, deleted_at` |
| 9 | `/api/v1/articles/{article_id}/publish` | `POST` | Editor con permiso `publish` | `Idempotency-Key` 24 h; congela snapshot antes de llamar Generadora; fallo = `retry_pending` | `expected_version` | `202 article_id, status=published, version, snapshot_id, generation_status, generation_id?` |
| 10 | `/api/v1/articles/{article_id}/schedule` | `POST` | Editor con permiso `publish` | `Idempotency-Key` 24 h; `publish_at` futura con zona horaria | `publish_at, expected_version` | `202 article_id, status=scheduled, version, schedule_id, publish_at` |
| 11 | `/api/v1/articles/{article_id}/preview` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; token aleatorio revocable; `noindex` | `expires_in?` | `201 preview_id, preview_url, token, expires_at` |
| 12 | `/api/v1/articles/{article_id}/preview/{preview_id}` | `DELETE` | Editor autenticado | Revoca el enlace de vista previa | `article_id, preview_id` | `200 preview_id, revoked=true` |
| 13 | `/api/v1/previews/{token}` | `GET` | Portador vigente | 404 si inválido, revocado o vencido; `X-Robots-Tag: noindex, nofollow` | `token` | `200 preview_id, expires_at, noindex, article` |
| 14 | `/api/v1/articles/{article_id}/revisions` | `GET` | Editor autenticado | Paginado, más reciente primero | `page?, per_page?` | `200 items[{revision_id,version,title,note,author_id,created_at}], total` |
| 15 | `/api/v1/articles/{article_id}/revisions/{revision_id}/restore` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; crea versión nueva sin borrar historial; 409 versión obsoleta | `expected_version` | `201 article, version, revision_id` |
| 16 | `/api/v1/categories` | `GET` | Editor o Astro | Categorías activas con `article_count` | `page?, per_page?, include_empty?` | `200 items[{category_id,name,slug,description,article_count}], total` |
| 17 | `/api/v1/categories` | `POST` | Editor autenticado | `Idempotency-Key` 24 h; 409 slug duplicado; 422 nombre vacío | `name, slug?, description?` | `201 category_id, name, slug, description` |
| 18 | `/api/v1/categories/{category_id}` | `PATCH` / `DELETE` | Editor / Admin | Editar datos o desactivar categoría | `name?, slug?, description?` | `200 categoría actualizada o desactivada` |
| 19 | `/api/v1/tags` | `GET` / `POST` | Editor o Astro | Listado con búsqueda `q` y creación idempotente | `name, slug?` | `200 items[]` / `201 tag_id, name, slug` |
| 20 | `/api/v1/media` | `GET` / `POST` | Editor autenticado | Subida multipart (máx 4 MB, `alt_text` obligatorio) y listado de biblioteca | `file, alt_text, caption?` | `200 items[]` / `201 media_id, url, mime_type, size_bytes` |
| 21 | `/api/v1/media/{media_id}/file` | `GET` | Público / Blog | Sirve el archivo binario desde MongoDB con `Cache-Control` inmutable | `media_id` | `200 binario imagen` |
| 22 | `/api/v1/media/{media_id}` | `DELETE` | Publisher / Admin | Elimina un medio de la biblioteca | `media_id` | `200 media_id, deleted=true` |
| 23 | `/api/v1/public/articles` | `GET` | Astro / Público | Solo `published`; filtros `category_id`, `category_slug`, `tag_id`, `q`, `updated_since`; cacheable | Query params | `200 items[], page, per_page, total` |
| 24 | `/api/v1/public/articles/{slug}` | `GET` | Astro / Público | Solo `published`; 404 si no existe o no es público | `slug` | `200 artículo, categorías, etiquetas y medios` |
| 25 | `/api/v1/internal/process-scheduled` | `POST` | Cron / Operación | Protegido por `X-Cron-Secret`; publica artículos programados vencidos | — | `200 processed` |
| 26 | `/api/v1/generations` y `/{id}/retry` | `GET` / `POST` | Panel CMS | Proxy autenticado hacia API Generadora sin exponer `GENERATOR_API_KEY` | `generation_id, reason?` | `200 items[]` / `202` |
| 27 | `/api/v1/admin/metrics/*` | `GET` | Panel CMS | Proxy autenticado hacia API de Métricas sin exponer `ADMIN_API_KEY` al navegador | `from, to, interval?, format?` | `200 resumen / páginas / fuentes / serie / CSV-JSON` |

---

## 6. Tabla de relevo y priorización

Vacíos para pasar de la especificación a la implementación. Prioridad 1: Productoras (Posts); Prioridad 2: Workers/Taskers; Prioridad 3: Frontends (Agents); Prioridad 0: fuera del alcance de esta API.

| Vacío identificado | Obligación que lo impone | Prioridad |
| --- | --- | --- |
| Persistencia y operaciones de artículos, categorías, etiquetas y medios en MongoDB. | La administradora necesita producir y organizar contenido propio; Astro requiere una fuente pública del CMS. | 1 – Productora (Posts) |
| Worker de programación (`scheduleWorker`) y disparo/reintento de generación estática. | Las publicaciones futuras y solicitudes de build no deben depender de una petición HTTP abierta. | 2 – Worker/Tasker |
| Integrar panel React (`/admin`) con autenticación, editor, historial, monitor de generación y biblioteca. | La administradora requiere interfaz para crear, editar, restaurar, previsualizar y verificar publicación. | 3 – Frontend (Agents) |
| Registrar eventos de navegación o ejecutar compilaciones estáticas directamente desde esta API. | La medición pertenece a la API de Métricas y el ciclo de compilación/despliegue pertenece a la API Generadora. | 0 – Fuera del alcance |
