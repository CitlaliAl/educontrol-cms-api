# EduControl Blog — API CMS

Backend REST del panel editorial y fuente pública de contenido para **EduControl Blog**, construido con **Node.js, TypeScript, Express y Mongoose (MongoDB)** siguiendo arquitectura en capas (`Controller`, `Service`, `Repository`, `Model/Schemas`).

La especificación completa del contrato se encuentra en [docs/ESPECIFICACION_API.md](./docs/ESPECIFICACION_API.md).

## Arquitectura de capas

```text
src/
  config/         # Variables de entorno, conexión MongoDB y bootstrap inicial
  controllers/    # Adaptadores HTTP REST (parseo de entrada, códigos de estado)
  middlewares/    # Autenticación JWT, roles, Idempotency-Key 24 h, manejo de errores, rate limit
  models/         # Esquemas Mongoose e invariantes de dominio
  repositories/   # Acceso a MongoDB desacoplado del dominio
  routes/         # Enrutadores /api/v1/*
  services/       # Casos de uso, concurrencia optimista, snapshots, revisiones, preview
  utils/          # Slugify, checksums SHA-256, cálculo de lectura, errores de dominio
  workers/        # Procesamiento de publicaciones programadas
  app.ts          # Ensamblado de Express y CORS
  server.ts       # Arranque HTTP local y worker periódico
api/
  index.ts        # Punto de entrada Serverless para Vercel
```

## Requisitos previos

- Node.js >= 20
- Base de datos MongoDB (local o MongoDB Atlas)

## Instalación y ejecución local

1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Crear el archivo `.env` a partir de `.env.example` (sin subir `.env` al repositorio):
   ```bash
   cp .env.example .env
   ```

3. Configurar `MONGODB_URI`, `JWT_SECRET` y credenciales iniciales en `.env`.

4. (Opcional) Poblar categorías y usuario inicial en MongoDB:
   ```bash
   npm run seed
   ```

5. Iniciar en desarrollo (puerto `8080`):
   ```bash
   npm run dev
   ```

6. Verificar estado:
   - `GET http://localhost:8080/api/v1/health`

## Pruebas automatizadas

Las pruebas de integración ejecutan el ciclo completo contra una instancia de MongoDB en memoria (`mongodb-memory-server`):

```bash
npm test
```

## Despliegue en Vercel

1. Sube este repositorio de forma independiente a GitHub.
2. Importa el repositorio en Vercel como proyecto separado (por ejemplo `educontrol-cms-api`).
3. En **Project Settings → Environment Variables**, configura sin guardar secretos en Git:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CORS_ORIGINS` (incluyendo la URL de producción y preview del frontend en Vercel)
   - `PUBLIC_CMS_URL` (URL pública asignada por Vercel a esta API)
   - `FRONTEND_URL` (URL pública del frontend en Vercel)
   - `GENERATOR_API_URL` y `GENERATOR_API_KEY`
   - `METRICS_API_URL` y `METRICS_ADMIN_API_KEY`
   - `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_NAME`, `ADMIN_BOOTSTRAP_PASSWORD` (para crear el usuario inicial en una base nueva)
4. Despliega y verifica `GET https://<tu-cms-api>.vercel.app/api/v1/health`.
