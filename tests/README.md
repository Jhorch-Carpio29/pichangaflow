# tests

Las cuatro pruebas del proyecto, todas en esta carpeta.

| Carpeta | Qué valida | Cómo |
|---|---|---|
| `pruebas-unitarias/` (`api/` y `web/`) | Reglas de negocio y componentes por separado | Sin red ni base de datos |
| `pruebas-de-integracion/` | Casos de uso del back trabajando con la base de datos y Redis | Con servicios reales |
| `pruebas-end-to-end/` | Recorridos completos de cada rol en el navegador | De la pantalla a la base de datos |
| `pruebas-de-carga/` | Que el sistema aguante 1,000 a 2,000 usuarios activos sin caerse | Simulación de usuarios simultáneos |

## Pruebas end-to-end en tu equipo

Next permite **un solo** servidor de desarrollo por proyecto.

- **Sin `npm run dev` abierto:** `npm run test:e2e`. Playwright levanta su propio servidor en el puerto 3100 y lo apaga al terminar.
- **Con `npm run dev` abierto (puerto 3000):** reutilízalo con `$env:PUERTO_E2E = "3000"; npm run test:e2e`.

Si Next avisa "Another next dev server is already running", cierra ese servidor (`Stop-Process -Id <PID>`, el PID sale en el aviso) y vuelve a correr las pruebas.
