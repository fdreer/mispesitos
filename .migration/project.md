# Project migration summary (Radix UI -> Base UI)

2026-11-29, whole-project migration on branch `migrate/radix-to-base-ui`.

## Dependency swap

- Added `@base-ui/react` (`1.9.0`) via `pnpm add @base-ui/react`.
- Updated `components.json`: `"style": "radix-nova"` -> `"base-nova"` (`shadcn info --json` now reports `"base": "base"`).
- Updated `next.config.ts`: `experimental.optimizePackageImports` changed from `["radix-ui"]` to `["@base-ui/react"]`.
- Removed `radix-ui` (`1.8.1`) via `pnpm remove radix-ui` (`-69` packages).
- Left non-Radix libraries untouched: `react-day-picker` (`calendar.tsx`), `recharts` (`chart.tsx`), `sonner` (`sonner.tsx`), plus plain HTML wrappers (`card.tsx`, `input.tsx`, `table.tsx`).

## Wrapper & app-code sweep

- Migrated all 13 Radix/Slot UI wrappers in dependency order (`button`, `badge`, `label`, `checkbox`, `switch`, `toggle`, `toggle-group`, `select`, `popover`, `dropdown-menu`, `dialog`, `sheet`, `alert-dialog`), preserving all local styling, variants, and hooks (`useVisualViewport`, `useSheetSwipeDismiss`, `DialogDismissContext`, `SheetDismissContext`).
- Updated `pagination.tsx` and link-styled `<Button asChild><Link /></Button>` sites (`quick-pay.tsx`, `movement-list.tsx`, `pnl-report.tsx`) to use `buttonVariants` on `<Link>` directly to preserve `role="link"`.
- Swept all app consumers for `asChild` -> `render`, `DropdownMenuItem` `onSelect` -> `onClick`, `DropdownMenuLabel` inside `DropdownMenuGroup` (`columns-menu.tsx`), `Checkbox` `indeterminate` split (`filter-shared.tsx`), `ToggleGroup` array value (`exchange-form.tsx`), `Select` `items` (`settings-form.tsx`) and `null`-safe `onValueChange`, `data-[state=*]` -> `data-popup-open` / `data-pressed` / `data-checked`, and controlled close on `AlertDialogAction` callers.
- Updated 5 test files (`category-manager.test.tsx`, `movement-list.test.tsx`, `exchange-form.test.tsx`, `settings-form.test.tsx`, `movement-filters.test.tsx`) to match Base UI DOM roles/attributes and jsdom pointer semantics.

## Final verification

- Leftover scan (`git grep -n -E "radix-ui|@radix-ui" src/`): 0 matches.
- `pnpm typecheck` (`tsc --noEmit`): passed (0 errors).
- `pnpm lint` (`eslint`): passed (0 errors; 3 pre-existing `<img>` warnings).
- `pnpm test` (`vitest run`): 49 test files passed, 587 tests passed.
- `pnpm build` (`next build`): succeeded cleanly (19 static pages + dynamic routes).

0 wrappers remain on Radix.
