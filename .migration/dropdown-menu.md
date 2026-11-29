# dropdown-menu

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/menu`.

## Changed

- `src/components/ui/dropdown-menu.tsx`:
  - Replaced `DropdownMenu` from `"radix-ui"` with `Menu` (`MenuPrimitive`) from `"@base-ui/react/menu"`.
  - Restructured `DropdownMenuContent` to `MenuPrimitive.Portal > MenuPrimitive.Positioner > MenuPrimitive.Popup`, hoisting and forwarding `align`, `alignOffset`, `side`, `sideOffset`. Rewrote `--radix-dropdown-menu-content-available-height` -> `--available-height`, `--radix-dropdown-menu-trigger-width` -> `--anchor-width`, `--radix-dropdown-menu-content-transform-origin` -> `--transform-origin`, and `data-[state=closed]:overflow-hidden` -> `data-closed:overflow-hidden`. Preserved `bg-obsidian` and `border-white/[0.06]`.
  - Updated `DropdownMenuLabel` -> `MenuPrimitive.GroupLabel`, `DropdownMenuCheckboxItem` indicator -> `MenuPrimitive.CheckboxItemIndicator`, `DropdownMenuRadioItem` indicator -> `MenuPrimitive.RadioItemIndicator`, `DropdownMenuSub` -> `MenuPrimitive.SubmenuRoot`, `DropdownMenuSubTrigger` -> `MenuPrimitive.SubmenuTrigger` (with `data-popup-open:*`).
  - Rebuilt `DropdownMenuSubContent` composing `DropdownMenuContent` with submenu defaults `align="start"`, `alignOffset={-3}`, `side="right"`, `sideOffset={0}`.
- Consumer updates:
  - `src/components/category-manager.tsx:116-148`: `DropdownMenuTrigger` `asChild` -> `render`; `DropdownMenuItem` `onSelect` -> `onClick`.
  - `src/components/movement-row-actions.tsx:36-57`: `DropdownMenuTrigger` `asChild` -> `render`; `DropdownMenuItem` `onSelect` -> `onClick`.
  - `src/components/filters/filter-panel.tsx:125-143`: `DropdownMenuTrigger` `asChild` -> `render`; `DropdownMenuItem` `onSelect` -> `onClick`.
  - `src/components/data-table/columns-menu.tsx:31-56`: `DropdownMenuTrigger` `asChild` -> `render`; wrapped `DropdownMenuLabel` and `DropdownMenuCheckboxItem`s in `DropdownMenuGroup` (required by Base UI `Menu.GroupLabel` context); removed `onSelect={(e) => e.preventDefault()}` from `DropdownMenuCheckboxItem`; `DropdownMenuItem` `onSelect` -> `onClick`.
- Test updates: `src/components/category-manager.test.tsx`, `src/components/movement-list.test.tsx`, `src/components/movement-filters.test.tsx` updated to open menu triggers via `fireEvent.click` (Base UI `Menu.Trigger` opens on click rather than `pointerDown`/synthetic `keyDown` Enter in jsdom).
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/dropdown-menu.tsx`): clean (0 matches).

## Left alone

- None.

## Behavior changes

- `DropdownMenuCheckboxItem` (`Menu.CheckboxItem`) has `closeOnClick` defaulting to `false` in Base UI (previously Radix closed on select unless `e.preventDefault()` was called; `columns-menu.tsx` wanted it to stay open anyway).
- `Menu.GroupLabel` requires being rendered inside `<Menu.Group>` (`DropdownMenuGroup`).
- `Menu.Trigger` opens on `click` (in real browsers Enter on `<button>` triggers `click`).

## Verify by hand

- Open row action menus in `/categorias` and `/egresos`/`/ingresos`, column visibility menu (`columns-menu`), and toolbar "Agregar filtro" menu (`filter-panel`); test arrow navigation, typeahead, checkbox toggling staying open, and Escape dismissal.
