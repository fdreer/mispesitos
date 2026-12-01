# UI, sistema visual y móvil

Convenciones de diseño, librería de componentes, streaming con Suspense y comportamiento móvil/PWA.

---

## Sistema visual y CSS (`src/app/globals.css`)

- **Un solo tema (oscuro):** inspirado en Linear (`#08090a`, Inter con tracking cerrado en pesos 400–590, bordes capilares en vez de sombras, lima ácido `#e4f222` como única acción cromática). No existe clase `.dark` ni `next-themes` (tampoco en `Toaster`).
- **Regla de contraste en estados:** sobre esta paleta los rellenos (`Graphite`, `--secondary`) quedan por debajo de 3:1 contra `Void`. Por eso todo control con estado debe cambiar el **color de la etiqueta** (`Fog` → `Mist` → `Paper`) y usar el relleno sólo como acompañamiento.
- **Escaneo de Tailwind:** `globals.css` abre con `@import "tailwindcss" source(none);` y `@source "../";` para que Tailwind no escanee `docs/` ni archivos fuera de `src/`.
- **Recharts:** los colores que recibe Recharts como strings JS viven en constantes nombradas dentro de los módulos de gráficos (`src/components/dashboard/charts.tsx`, `src/components/charts/chart-helpers.tsx`).

---

## Componentes sobre Base UI (`@base-ui/react`)

- La app migró por completo de Radix UI a **`@base-ui/react`** (estilo `base-nova` en `components.json`); `radix-ui` fue removido del proyecto.
- `next.config.ts` declara `experimental.optimizePackageImports: ["@base-ui/react"]`.
- `Label` es un elemento `<label>` nativo (sin primitiva externa).
- Los formularios usan `useId()` para evitar colisiones de `id` cuando conviven con la barra de filtros o múltiples instancias.
- **Propagación en filas expandibles:** las celdas de acciones en tablas cortan la propagación de clics y teclas para evitar que interactuar con portales o botones despliegue/pliegue la fila.
- **Selector de categoría (`category-picker.tsx`):** despliega el panel inline (no en un portal externo) siguiendo el patrón combobox ARIA 1.2 con `aria-activedescendant`, evitando bloqueos de scroll dentro de diálogos y recordando la última categoría usada en `localStorage` por tipo.

---

## Streaming con Suspense y verificación en navegador

Las pantallas envían su estructura por partes con límites de Suspense propios (`src/app/(app)/loading.tsx` actúa sólo como fallback de nivel de grupo):

| Pantalla | Qué sale primero | Qué espera |
|---|---|---|
| `/ingresos`, `/egresos` | título; luego botón "Nuevo" y barra de filtros | tabla (con pastillas de estado y totales) |
| `/dashboard`, `/cambios` | título | contenido principal en un solo bloque |
| `/categorias` | título | gestor de categorías |
| `/ajustes` | título y tarjeta | campos del formulario |

> [!NOTE]
> **Caveat para navegadores automatizados (`requestAnimationFrame`):** React revela los boundaries de Suspense mediante `requestAnimationFrame`. Si la pestaña queda oculta (`document.visibilityState === "hidden"`), el navegador congela `rAF` y el esqueleto queda en pantalla indefinidamente aunque el HTML ya haya llegado. Antes de diagnosticar un cuelgue en verificación automatizada, comprobar que la pestaña esté visible/en foco.

---

## Móvil y PWA (`src/app/manifest.ts`, `src/app/layout.tsx`)

- **PWA standalone:** `manifest.ts` y `layout.tsx` configuran `viewportFit: "cover"`, `appleWebApp` (`statusBarStyle: "black"`), iconos propios (`icon.png`, `apple-icon.png`, `favicon.ico`, `public/brand/`) y padding de `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)` para iOS.
- **Navegación móvil (`src/components/app-sidebar.tsx`, `src/lib/mobile-nav.ts`):** riel lateral sólo en escritorio; en móvil, barra inferior fija (`Inicio · Egresos · + · Ingresos · Más`) y hoja inferior `Más` para el resto de rutas.
- **Carga rápida diferida (`src/components/quick-add-sheet.tsx`, `src/server/actions/quick-add.ts`):** el `+` central dispara un evento global (`openQuickAddSheet`). Los catálogos (categorías, tarjetas, sugerencias) se piden bajo demanda vía Server Action `loadQuickAddData()` al abrir la hoja, en lugar de cargarse en el layout en cada navegación.
- **Hojas inferiores:** `MovementFormDialog` y `QuickAddSheet` se muestran como hoja inferior (`92dvh`) con cierre por arrastre en móvil y diálogo centrado en escritorio. En móvil, el listado usa `"Cargar más"` (`fetchMovementListPage`) sin alterar `?page=` en la URL.
