# Quickstart: Servicios externos

1. Sin claves: escribir un DNI en "Registrar cliente" muestra "No lo encontramos: escríbelo a mano" y se guarda igual.
2. Con claves (`DECOLECTA_TOKEN`, `APIPERU_TOKEN`, `FACTILIZA_TOKEN` en `apps/api/.dev.vars` o `wrangler secret put`): el nombre aparece solo; la segunda vez sale de la caché.
3. Crear una empresa escribiendo el RUC: se llena la razón social y se ve el estado.
4. En la página del complejo, elegir un turno de mañana en una cancha al aire libre: la barra muestra el clima de esa hora.
5. Pruebas: `npm run test:unit` y `npx playwright test tests/pruebas-end-to-end/externos.spec.ts`.
