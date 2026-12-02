# Quickstart: Empresas y subdominios

## Preparar

1. Instalar: `npm install`
2. Agregar en `apps/api/.dev.vars` la línea `CONFIAR_HOST_REENVIADO=si`.
3. Crear las tablas: `npm run migrar`
4. Crear el Admin Global: `npm run crear-admin`
5. Iniciar: `npm run dev`

## Comprobar

| Paso | Resultado esperado |
|---|---|
| Abrir `http://admin.localhost:3000` | Pantalla de ingreso |
| Ingresar | Panel global |
| Crear una empresa con subdominio `canchaslima` | Queda activa en menos de 2 min |
| Abrir `http://canchaslima.localhost:3000` | Página con su nombre y color |
| Suspenderla y recargar su dirección | Aviso de servicio suspendido |
| Reactivarla | La página vuelve a verse |
| Abrir `http://noexiste.localhost:3000` | "Complejo no encontrado" |

## Pruebas

Los comandos son los de la funcionalidad 001. Las de integración usan `TEST_DATABASE_URL` con un rol que pueda crear bases.
