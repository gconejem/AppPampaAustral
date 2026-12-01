# AGENTS.md — Contexto del Proyecto AppPampaAustral

Este archivo proporciona contexto persistente del proyecto **AppPampaAustral** para que el agente comprenda la arquitectura, el dominio, las rutas, el modelo de datos y las convenciones desde el inicio de cada tarea.

> **Reglas canónicas:** Respetar siempre [`REGLAS.md`](./REGLAS.md). En particular:
> - **NO** agregar líneas en blanco adicionales entre líneas de código al modificar archivos; respetar la densidad visual existente.
> - Respetar el formato Prettier del proyecto (`.prettierrc.json`): sin punto y coma (`semi: false`), comillas simples (`singleQuote: true`, `jsxSingleQuote: true`), 2 espacios, `printWidth: 120`, `trailingComma: "none"`, `arrowParens: "avoid"`.

---

## 1. Descripción y Dominio

**AppPampaAustral** es el sistema web de gestión operativa y comercial para un **laboratorio de control de calidad y ensayos de materiales de construcción** (Pampa Austral, Chile).

Flujo principal de negocio:
1. **Comercial:** Gestión de **Clientes**, **Obras**, **Contactos**, **Productos/Servicios** (incluye paquetes y **Listas de Precios**) y **Cotizaciones**.
2. **Operaciones / Terreno:** **Solicitudes** → **Agenda** de visitas a terreno (FullCalendar + gestión de visitas, asignación de laboratoristas y equipos) → **Órdenes de Trabajo (OT)** (con integración a app móvil en `/api/v1/*`).
3. **Laboratorio / Control Interno:** Codificación y seguimiento de **RCM** (Registro de Control de Muestras), **Códigos Agrupadores**, **Muestras**, **Probetas**, **Servicios/Ensayos** e historiales de estado (operativo y administrativo).
4. **Informes y Activos:** Generación de informes técnicos (Densidad, Hormigón) en HTML/PDF, gestión de **Equipos** y sus **Calibraciones**.

---

## 2. Stack Tecnológico y Comandos

- **Framework:** Next.js `14.2.5` (App Router principal + rutas puntuales heredadas en `src/pages/api/rcm`)
- **UI:** React `18.3`, TypeScript `5.5`, MUI v5 (`@mui/material`, `@mui/x-date-pickers-pro`, plantilla **Materio**), Tailwind CSS `3.4`, Remix Icons (`ri-*`)
- **Estado y Formularios:** Redux Toolkit (`src/redux-store`), `react-hook-form`, `@tanstack/react-table`, `@fullcalendar/*`
- **Base de Datos:** PostgreSQL con Prisma `6.2.1` (`prisma/schema.prisma`)
- **Autenticación:** NextAuth v5 beta (`next-auth@5.0.0-beta.25`), Credentials Provider + JWT (`src/lib/auth.ts`)
- **Documentos y Exportación:** `puppeteer`, `jspdf` + `jspdf-autotable`, `xlsx`, `nodemailer`

### Comandos (`package.json`)
- `npm run dev` — Levanta Next.js en **puerto `3001`** (`NODE_OPTIONS=--max-old-space-size=4096`)
- `npm run build` — `next build --no-lint` (nota: `next.config.mjs` tiene `typescript.ignoreBuildErrors: true`)
- `npm run start` — Inicia producción en puerto `3001`
- `npm run lint` / `npm run lint:fix` — ESLint
- `npm run format` — Prettier sobre `src/**/*.{js,jsx,ts,tsx}`
- `npm run prisma:seed` — Ejecuta `node prisma/seed.js`

---

## 3. Estructura de Directorios y Aliases

### Aliases (`tsconfig.json`)
- `@/*` → `./src/*`
- `@core/*` → `./src/@core/*` (núcleo plantilla Materio)
- `@layouts/*` → `./src/@layouts/*` (layouts Vertical/Horizontal/Blank)
- `@menu/*` → `./src/@menu/*` (navegación Materio)
- `@components/*` → `./src/components/*`
- `@views/*` → `./src/views/*`
- `@configs/*` → `./src/configs/*`
- `@data/*` → `./src/data/*`
- `@assets/*` → `./src/assets/*`

### Organización de `src/`
- `src/app/[lang]/(dashboard)/apps/*` — Páginas del dashboard (App Router). La lógica de UI vive en `src/views/apps/*`.
- `src/app/(blank-layout-pages)/login` — Pantalla de login.
- `src/app/informes/{densidad,hormigon}` — Vistas de informes.
- `src/app/admin` — Administración (usuarios, roles, permisos).
- `src/app/api/*` — Route Handlers REST (App Router).
- `src/pages/api/rcm/*` — Endpoints legacy de RCM (Pages Router).
- `src/views/apps/*` — Componentes de página/módulo (formularios, tablas, modales, sidebars, PDFs).
- `src/components/*` — Componentes compartidos (`layout/vertical/VerticalMenu.tsx`, `dialogs/`, `admin/`, etc.).
- `src/lib/*` — `prisma.ts` (singleton PrismaClient), `auth.ts` (NextAuth), `email-simple.ts`, `email-templates.ts`, `informeHtml.ts`, `lab-formularios.ts`, `lab-muestreos.ts`, `orden-trabajo-tarjetas.ts`.
- `src/constants/*` — Estados (`operationalStates.ts`, `administrativeStates.ts`, `ensayoStates.ts`), `roles.ts`, `sectoresComerciales.ts`.
- `src/utils/*` — `dateUtils.ts` (zona horaria), `agendaStatusUtils.ts`, `recurringEventUtils.ts`, `rut-utils.ts`, etc.
- `src/hooks/*` — `usePermissions.ts`, `useRegionesYComunas.ts`, `useUbicacion.ts`.
- `src/permisos/permisos.ts` — Constantes de permisos RBAC.
- `src/redux-store/` — Store Redux (`calendar`, `chat`, `kanban`, `email`).

---

## 4. Mapa de Módulos Funcionales

| Módulo | Ruta UI (`/[lang]/apps/...`) | Vistas (`src/views/...`) | API (`src/app/api/...`) | Modelos Prisma |
| :--- | :--- | :--- | :--- | :--- |
| **Cotizaciones** | `invoice/{list,add,edit,preview,duplicate}` | `apps/invoice` | `cotizaciones/*` | `Cotizacion`, `DetalleCotizacion` |
| **Solicitudes** | `requests`, `requests/{create,stats}` | `apps/requests` | `requests/*` | `Solicitud` |
| **Agenda (Calendario)** | `calendar` | `apps/calendar` | `agenda/*` | `Agenda`, `AgendaAsignado`, `AgendaEquipo`, `AgendaServicio`, `ContactoAgenda` |
| **Gestión de Agenda / OT** | `otmanagement` | `apps/otmanagement` | `gestionvisita/*`, `ot/*`, `estados-ot`, `tipo-orden-trabajo` | `OrdenTrabajo`, `TipoOrdenTrabajo`, `EstadoOT` + 7 subtipos |
| **Control Interno / RCM** | `internalcontrol`, `rcmnavigator`, `rcmnavigatordetail`, `rcmdetallenavigator`, `rcm-edit/[id]`, `view-rcm/[id]`, `encoder` | `apps/internalcontrol`, `apps/rcm*`, `apps/encoder` | `rcm/*`, `muestra/*`, `probeta/*`, `servicioMuestra/*`, `codigo-agrupador/*`, `src/pages/api/rcm/*` | `RCM`, `Muestra`, `Probeta`, `ServicioRCM`, `SubProductoServicioRCM`, `ServicioMuestra`, `ResultadoEnsayoMuestra`, `CodigoAgrupador`, `RCMHistory`, `ServicioMuestraHistorial` |
| **Clientes / Obras / Contactos** | `clients`, `works`, `contacts` | `apps/clients`, `apps/works`, `apps/contacts` | `clientes/*`, `obras/*`, `contacts/*`, `contactos-obra/*`, `comunas/*` | `Cliente`, `CondicionComercial`, `Obra`, `Contacto`, `ClienteContacto`, `ContactoObra`, `Region`, `Comuna`, `ReferenciaDensidad`, `ReferenciaLbotmae` |
| **Productos y Precios** | `products`, `products/{add,importar,pricelist}` | `apps/products` | `productos/*`, `lista-precios`, `listas-precios` | `Producto`, `ProductoPaquete`, `ListaPrecio`, `ProductoListaPrecio` |
| **Equipos y Calibraciones** | `equipos/list` | `apps/equipos` | `equipos/*`, `calibracion-equipo/*` | `Equipo`, `TipoEquipo`, `CalibracionEquipo`, `DetalleCalibracion` |
| **Informes** | `/informes/{densidad,hormigon}` | `informes/` | `informes/{densidad,hormigon}/*` | `RCM`, `Muestra`, `ResultadoEnsayoMuestra`, `OrdenTrabajo` |
| **App Móvil / Integración** | `json-upload`, `/[lang]/apps/api*` | `apps/json-upload` | `v1/*`, `agenda/app`, `equipo/app`, `obra/app` | `OrdenTrabajo`, `Agenda`, `Obra`, `Equipo` |
| **Admin / Usuarios / Roles** | `/admin` | `components/admin` | `admin/{users,roles,permissions}`, `users/*`, `roles`, `permissions` | `User`, `Rol`, `Permission`, `UserRol`, `RolPermiso` |

---

## 5. Resumen del Modelo de Datos (`prisma/schema.prisma`)

- **Catálogos base:** `Region` → `Comuna`, `Area` → `Familia` / `ParametroArea` (`MATERIAL`, `ITEM`, `GRADO`), `TipoEquipo`, `TipoOrdenTrabajo`, `EstadoOT`, `Servicio`.
- **Comercial:** `Cliente` (RUT único) ↔ `Contacto` (vía `ClienteContacto`), `Obra` ↔ `ContactoObra`, `Producto` (soporta paquetes vía `ProductoPaquete`) ↔ `ListaPrecio` (`ProductoListaPrecio`), `Cotizacion` (`TipoCotizacion`: `A|B|C|D`; `EstadoCotizacion`: `BORRADOR|COTIZADA|GESTIONADA|ACEPTADA|SIN_RESPUESTA|RECHAZADA`) → `DetalleCotizacion`.
- **Terreno:** `Solicitud` → `Agenda` (`EstadoAgenda`: `CREADA|ELIMINADA|AGENDADA|SUSPENDIDA|SUSPENDIDA_TERRENO|COMPLETADA|EN_REVISION|ANULADA|RECIBIDA_OK|CODIFICADA`; `MotivoSuspension`) → `OrdenTrabajo` (correlativo controlado por `OTCorrelativoCounter`).
- **Subtipos 1:1 de `OrdenTrabajo`:** `AceptacionVisita`, `Densidad`, `HormigonFresco`, `Testigos`, `ExtraccionAsfaltica`, `MuestreoMaterial`, `RetiroProbeta` (almacenan datos técnicos y campos `Json`).
- **Laboratorio:** `OrdenTrabajo` → `RCM` (`rcmType`: `'Muestra' | 'Control' | 'Servicio'`) y `CodigoAgrupador` (M:N vía `CodigoAgrupadorRcm` y `CodigoAgrupadorEnsayo`). Un `RCM` tiene `ServicioRCM` (con `SubProductoServicioRCM`), `Muestra` (con `Probeta`, `ServicioMuestra`, `ResultadoEnsayoMuestra`) e historiales (`RCMHistory`, `ServicioMuestraHistorial`).

---

## 6. Autenticación, Permisos e i18n

- **Auth:** `src/lib/auth.ts` (NextAuth v5, JWT 30 días, `bcryptjs`). En `session` callback se consultan en BD los roles (`UserRol → Rol`) y permisos (`RolPermiso → Permission`) y se adjuntan en `session.user.roles` y `session.user.permissions`.
- **Permisos en UI:** Usar `usePermissions()` (`hasPermission`, `hasRole`) o `usePermiso()` de `src/hooks/usePermissions.ts`, con las claves definidas en `src/permisos/permisos.ts` (`empresa.*`, `productos.*`, `cotizaciones.*`, `solicitudes.*`, `agenda.*`, `control.*`). El menú lateral real está en `src/components/layout/vertical/VerticalMenu.tsx` (no en `verticalMenuData.tsx`).
- **Rutas y Locale:** Las rutas del dashboard cuelgan de `/[lang]/...` (`src/configs/i18n.ts`: `en`, `fr`, `ar`, default `en`), aunque los textos de la interfaz están en **español**. La raíz `/` redirige a `/home`.
- **Middleware:** Existen `middleware.ts` en raíz y `src/middleware.ts` (CORS + redirección `/[lang]/login` → `/login`). Next.js prioriza `src/middleware.ts` cuando existe directorio `src/`.

---

## 7. Convenciones Críticas y Puntos de Atención

1. **Zona horaria / Fechas en Agenda (Chile):**
   - **NO** usar `toISOString()` directamente para enviar fechas de visitas al backend ni mezclar conversiones UTC/local.
   - Usar siempre las utilidades de `src/utils/dateUtils.ts` (`formatDateForBackend`, `parseDateFromBackend`, `formatDateForInput`, `formatBackendDateForInput`) y en backend `parseLocalDate` (ver detalle en `TIMEZONE_FIX_README.md`).
2. **Prisma Client:**
   - Importar el singleton `prisma` desde `@/lib/prisma` en lugar de instanciar `new PrismaClient()` por archivo.
3. **Endpoints de RCM:**
   - Existen endpoints tanto en `src/app/api/rcm/*` (App Router) como en `src/pages/api/rcm/*` (Pages Router). Verificar ambos antes de modificar lógica de RCM.
4. **Menú de navegación:**
   - El menú activo es `src/components/layout/vertical/VerticalMenu.tsx` (hardcodeado con chequeos de permisos); `src/data/navigation/verticalMenuData.tsx` es residual de la plantilla.
5. **Seguridad / Datos sensibles:**
   - Nunca commitear ni exponer credenciales de `.env`. La tabla `Permission` mantiene el campo `assignedTo String[]` por compatibilidad con producción; no eliminarlo.
