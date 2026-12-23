# Diseño en Cape — Mis Pesitos

Copia sincronizada del proyecto **Mis Pesitos** de Cape (`01MAHTTQW1R4D64AAG9BKDENFE`) para consultar, versionar y mantener el design system en GitHub (compatible con macOS y Windows).

> [!NOTE]
> `src/app/globals.css` usa `@import "tailwindcss" source(none);` + `@source "../";`, por lo que `docs/cape/` no afecta al bundle, ni a Tailwind, ni a TypeScript/ESLint.

## Flujo de trabajo

- **En macOS (con Cape):** editá en Cape (manualmente o vía MCP) y corré `pnpm cape:sync` antes de hacer `git commit` / `git push`.
- **En otra Mac después de `git pull`:** cerrá Cape (o recargá después), corré `pnpm cape:import` y el proyecto queda actualizado en tu workspace local de Cape (detectado automáticamente desde `~/Library/Application Support/Cape/settings.json`).
- **En Windows / Linux (sin Cape):** consultá [`tokens.json`](./tokens.json), las capturas `shot.png` y los archivos `index.html` dentro de `project/` directamente en el navegador o desde tu editor/agente.

## Estructura

- [`project/project.json`](./project/project.json): manifiesto nativo de Cape (5 páginas, 16 frames).
- [`tokens.json`](./tokens.json): 35 design tokens extraídos automáticamente (temas: `Dark`, `Light`).
- `project/`: copia fiel de la carpeta del proyecto en Cape (HTML editable + capturas `shot.png`).

## Índice de páginas y frames

### Foundations (`palette`)
| Frame | Ancho | HTML | Captura |
| --- | ---: | --- | --- |
| `01 · Brand & Colors` | 1200px | [index.html](./project/foundations/01-brand-colors/index.html) | [shot.png](./project/foundations/01-brand-colors/shot.png) |
| `02 · Typography & Radii` | 1200px | [index.html](./project/foundations/02-typography-radii/index.html) | [shot.png](./project/foundations/02-typography-radii/shot.png) |

### Pages · Desktop (`desktop`)
| Frame | Ancho | HTML | Captura |
| --- | ---: | --- | --- |
| `01 · Dashboard` | 1440px | [index.html](./project/pages-desktop/01-dashboard/index.html) | [shot.png](./project/pages-desktop/01-dashboard/shot.png) |
| `02 · Movimientos` | 1440px | [index.html](./project/pages-desktop/02-movimientos/index.html) | [shot.png](./project/pages-desktop/02-movimientos/shot.png) |
| `03 · Tarjetas` | 1440px | [index.html](./project/pages-desktop/03-tarjetas/index.html) | [shot.png](./project/pages-desktop/03-tarjetas/shot.png) |
| `04 · Informes` | 1440px | [index.html](./project/pages-desktop/04-informes/index.html) | [shot.png](./project/pages-desktop/04-informes/shot.png) |
| `05 · Cambios` | 1440px | [index.html](./project/pages-desktop/05-cambios/index.html) | [shot.png](./project/pages-desktop/05-cambios/shot.png) |
| `06 · Categorías` | 1440px | [index.html](./project/pages-desktop/06-categor%C3%ADas/index.html) | [shot.png](./project/pages-desktop/06-categor%C3%ADas/shot.png) |
| `07 · Ajustes` | 1440px | [index.html](./project/pages-desktop/07-ajustes/index.html) | [shot.png](./project/pages-desktop/07-ajustes/shot.png) |
| `08 · Auth & Onboarding` | 1200px | [index.html](./project/pages-desktop/08-auth-onboarding/index.html) | [shot.png](./project/pages-desktop/08-auth-onboarding/shot.png) |

### Pages · Mobile (`phone`)
| Frame | Ancho | HTML | Captura |
| --- | ---: | --- | --- |
| `01 · Dashboard` | 390px | [index.html](./project/pages-mobile/01-dashboard/index.html) | [shot.png](./project/pages-mobile/01-dashboard/shot.png) |
| `02 · Movimientos` | 390px | [index.html](./project/pages-mobile/02-movimientos/index.html) | [shot.png](./project/pages-mobile/02-movimientos/shot.png) |

### Components (`grid`)
| Frame | Ancho | HTML | Captura |
| --- | ---: | --- | --- |
| `01 · Buttons & Badges` | 1200px | [index.html](./project/components/01-buttons-badges/index.html) | [shot.png](./project/components/01-buttons-badges/shot.png) |
| `02 · Inputs, Cards & Navigation` | 1200px | [index.html](./project/components/02-inputs-cards-navigation/index.html) | [shot.png](./project/components/02-inputs-cards-navigation/shot.png) |

### Forms (`pencil`)
| Frame | Ancho | HTML | Captura |
| --- | ---: | --- | --- |
| `01 · Movimiento & Quick Add` | 1200px | [index.html](./project/forms/01-movimiento-quick-add/index.html) | [shot.png](./project/forms/01-movimiento-quick-add/shot.png) |
| `02 · Cambios, Tarjetas & Categorías` | 1200px | [index.html](./project/forms/02-cambios-tarjetas-categor%C3%ADas/index.html) | [shot.png](./project/forms/02-cambios-tarjetas-categor%C3%ADas/shot.png) |

## Design Tokens

### Brand
| Token | Dark | Light |
| --- | --- | --- |
| `--acid-lime` | `#e4f222` | `#677500` |
| `--coral-red` | `#eb5757` | `#d93838` |
| `--ember-orange` | `#f2994a` | `#d97724` |
| `--iris-violet` | `#6366f1` | `#4f46e5` |
| `--lavender` | `#8b5cf6` | `#7c3aed` |
| `--pulse-green` | `#27a644` | `#168a34` |
| `--signal-teal` | `#02b8cc` | `#028fa0` |

### Neutral
| Token | Dark | Light |
| --- | --- | --- |
| `--ash` | `#62666d` | `#868e96` |
| `--bone` | `#e5e5e6` | `#161b22` |
| `--carbon` | `#0f1011` | `#ffffff` |
| `--fog` | `#8a8f98` | `#5c6470` |
| `--graphite` | `#23252a` | `#e2e6ec` |
| `--mist` | `#d0d6e0` | `#24292f` |
| `--obsidian` | `#161718` | `#f1f3f5` |
| `--paper` | `#ffffff` | `#08090a` |
| `--smoke` | `#383b3f` | `#cbd2dc` |
| `--void` | `#08090a` | `#f8f9fa` |

### Surface
| Token | Dark | Light |
| --- | --- | --- |
| `--background` | `var(--void)` → `#08090a` | `#f8f9fa` |
| `--border` | `var(--graphite)` → `#23252a` | `#e2e6ec` |
| `--card` | `var(--carbon)` → `#0f1011` | `#ffffff` |
| `--foreground` | `var(--mist)` → `#d0d6e0` | `#24292f` |
| `--muted` | `var(--obsidian)` → `#161718` | `#f1f3f5` |
| `--muted-foreground` | `var(--fog)` → `#8a8f98` | `#5c6470` |
| `--popover` | `var(--obsidian)` → `#161718` | `#ffffff` |

### Semantic
| Token | Dark | Light |
| --- | --- | --- |
| `--destructive` | `var(--coral-red)` → `#eb5757` | `#d93838` |
| `--primary` | `var(--acid-lime)` → `#e4f222` | `#d8eb14` |
| `--primary-foreground` | `#08090a` | `#08090a` |
| `--ring` | `var(--mist)` → `#d0d6e0` | `#24292f` |

### Typography
| Token | Dark | Light |
| --- | --- | --- |
| `--font-mono` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` |
| `--font-sans` | `"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | `"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` |

### Radius
| Token | Dark | Light |
| --- | --- | --- |
| `--radius-lg` | `6px` | `6px` |
| `--radius-md` | `4px` | `4px` |
| `--radius-pill` | `9999px` | `9999px` |
| `--radius-sm` | `2px` | `2px` |
| `--radius-xl` | `12px` | `12px` |
