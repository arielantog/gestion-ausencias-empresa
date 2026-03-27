# Gestion de Ausencias Empresa

Proyecto interno para registrar y aprobar vacaciones, dias de estudio, medico programado, tramites personales y configuracion de feriados o dias especiales.

## Stack
- Frontend: HTML + CSS + JavaScript vanilla
- Backend: Node.js + Express (ES Modules)
- Base de datos: PostgreSQL en Neon
- Herramientas: nodemon, dotenv, cors

## Estructura
- `frontend/`: interfaz del tablero
- `backend/`: servidor Express + API demo en memoria
- `docs/`: reservado para documentacion funcional o tecnica

## Instalacion
1. Ir al backend:
   - `cd backend`
2. Instalar dependencias:
   - `npm install`
3. Crear archivo de entorno:
   - copiar `.env.example` a `.env`
4. Inicializar esquema:
   - `npm run db:init`
5. Sincronizar catalogo base:
   - `npm run db:seed`
6. Levantar en desarrollo:
   - `npm run dev`

Abrir en navegador: `http://localhost:4100`

## Endpoints
- `GET /api/health`
- `GET /api/bootstrap`
- `POST /api/requests`
- `PATCH /api/requests/:id/status`
- `POST /api/special-days`
- `DELETE /api/special-days/:id`

## Neon
- La conexion queda configurada en `backend/.env`
- Si despues cambias la password en Neon Console, solo reemplaza el valor de `DATABASE_URL`
- `db:seed` ya no inserta personas, coordinadores ni solicitudes demo; solo asegura el catalogo base de tipos de licencia

## Login demo
- Personas: `ana`, `bruno`, `carla`, `diego`, `elena`
- Coordinadores: `lucia`, `martin`
- Password temporal para todos: `demo123`
