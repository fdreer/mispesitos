# toggle-group

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/toggle-group` + `@base-ui/react/toggle`.

## Changed

- `src/components/ui/toggle-group.tsx`: Replaced `"radix-ui"` with callable `ToggleGroup` (`@base-ui/react/toggle-group`) and `Toggle` (`@base-ui/react/toggle`) for `ToggleGroupItem`. Preserved `spacing`, `orientation`, `variant`, and `size` context propagation.
- `src/components/exchange-form.tsx:36-50`: Removed `type="single"`, changed `value={direction}` -> `value={[direction]}`, updated `onValueChange` to `(v) => v[0] && setDirection(v[0] as "buy" | "sell")`, and rewrote `data-[state=on]:text-paper` -> `data-pressed:text-paper`.
- `src/components/exchange-form.test.tsx:47,56`: Updated `getByRole("radio", ...)` queries to `getByRole("button", ...)` because Base UI `ToggleGroup` renders toggle buttons (`aria-pressed`) rather than `role="radio"`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/toggle-group.tsx`): clean (0 matches).

## Left alone

- None.

## Behavior changes

- Base UI `ToggleGroup` items render as `<button aria-pressed>` (`role="button"`) instead of Radix's `role="radio"`, and `value`/`onValueChange` always use string arrays even in single-selection mode.

## Verify by hand

- On `/cambios`, switch between "Comprar dólares" and "Vender dólares" via click and arrow keys; verify active text color (`text-paper`), suggested rate updates, and clicking the already-active item keeps a direction selected.
