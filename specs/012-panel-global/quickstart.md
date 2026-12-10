# Quickstart: Panel global

1. `npm run db:migrar` (aplica la migración 6 de control).
2. `npm run dev` e ingresar como Admin Global en `http://admin.localhost:3000`.
3. Panel: hacer una reserva y una venta en un complejo; recargar el panel y verlas en "hoy".
4. Auditoría global: suspender y reactivar una empresa; filtrar por "Suspensiones".
5. Planes y suscripciones: crear el plan "Inicial" (1 cancha, 2 personas); registrar un pago de 1 mes a una empresa y ver su vencimiento.
6. Base de conocimiento: crear una ficha y preguntarla en el robot de un complejo.
7. Robot del panel global: "¿cuántas empresas están activas?".
8. Pruebas: `npm run verificar`, `npm run test:unit`, `npx playwright test`.
