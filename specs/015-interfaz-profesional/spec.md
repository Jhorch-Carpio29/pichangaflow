# Feature Specification: Interfaz profesional

**Feature Branch**: `015-interfaz-profesional`
**Created**: 2026-12-10
**Status**: Draft
**Input**: "Mejora el UX/UI de cada rol a un nivel top, sobre todo los dashboards; el cajero y el garitero no tienen dashboard". Referencias del usuario: Materio, Argon, CoreUI, Modernize y TailAdmin (htmlrev.com).

**Requisitos que cubre**: RNF-USA (usabilidad y accesibilidad), criterio 7 de la rúbrica (interfaz y experiencia de usuario) y RF-REP-01 para los nuevos dashboards.

**Fuera de alcance**: modo oscuro y nuevas reglas de negocio. Si falta alguna función en una pantalla, se agrega en la parte de esa pantalla.

Se entrega en 3 partes, con un PR cada una:

1. **Base visual** (esta parte): colores, sombras, menú lateral, barra superior, encabezado de página, buscador rápido y componentes comunes.
2. **Dashboards** de los 5 roles, incluidos los nuevos del cajero y del garitero.
3. **Pantallas** de cada rol, una por una.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Un panel que se ve profesional en todos los roles (Priority: P1)

Cualquier rol ve el mismo estándar: menú lateral claro con la opción activa en el color de su complejo, barra superior con buscador y cuenta, encabezado con la ruta de la página y tarjetas limpias.

**Independent Test**: Abrir `/vista-previa` y recorrer los 5 roles: se ven igual de ordenados y con el color de marca en la opción activa.

**Acceptance Scenarios**:

1. **Given** cualquier pantalla del panel, **When** se abre, **Then** el título está en el encabezado de la página con su grupo del menú (por ejemplo, "Caja y tienda / Tienda").
2. **Given** un complejo con color de marca, **When** se abre su panel, **Then** la opción activa del menú, los botones principales y los acentos usan ese color.
3. **Given** las pruebas de accesibilidad (axe), **When** corren, **Then** no hay errores de contraste ni de estructura.

### User Story 2 - Ir a cualquier pantalla escribiendo (Priority: P2)

Con Ctrl + K (o el botón "Buscar") se abre un buscador de las pantallas del rol; se escribe parte del nombre y Enter lleva a la pantalla.

**Acceptance Scenarios**:

1. **Given** el panel del cajero, **When** pulsa Ctrl + K y escribe "tien", **Then** aparece "Tienda" y Enter lo lleva ahí.
2. **Given** un texto sin resultados, **When** se escribe, **Then** se avisa "Sin resultados".

## Requirements *(mandatory)*

- **FR-001**: Tokens de diseño nuevos (fondo, superficies, bordes, texto, sombras y radios) en un solo archivo; las pantallas no usan colores sueltos.
- **FR-002**: Menú lateral claro, contraíble, con grupos titulados y la opción activa resaltada con el color de marca.
- **FR-003**: Barra superior con botón de menú en celular, buscador rápido (Ctrl + K), campana y cuenta.
- **FR-004**: Encabezado de página con la ruta (grupo / pantalla) y el título como único `h1`.
- **FR-005**: Botones, campos, selectores, pestañas, tablas, etiquetas, avisos, diálogos y estados vacíos con el nuevo estilo y sin cambiar su uso.
- **FR-006**: Cumple WCAG 2.1 AA (las pruebas e2e con axe siguen pasando).

## Success Criteria *(mandatory)*

- **SC-001**: Las 275 pruebas e2e y las unitarias pasan sin quitar ninguna.
- **SC-002**: El usuario aprueba el estilo en capturas antes de unir el PR.
