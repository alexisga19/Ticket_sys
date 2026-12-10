# Venta de boletos (primer avance)
## Ejecutar
    docker compose up --build
- Cliente: http://localhost:8080
- Admin: http://localhost:8080/admin.html (clave: admin123)

## Estructura
- db/init.sql: tablas, trigger de asientos y datos de prueba
- backend/server.js: API REST
- frontend/: cliente (index.html, app.js) y administrador (admin.html)

## Secuencia
1. GET /api/eventos llena la galería.
2. GET /api/funciones/:id/asientos dibuja el mapa y se repite cada 7 s.
3. POST /api/compras ocupa los asientos en una transacción (409 si alguien ganó).
4. GET /api/boletos/:codigo genera el PDF.

Si cambias init.sql: `docker compose down -v` (BORRA todos los datos) y vuelve a levantar.
