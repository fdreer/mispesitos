# checkbox

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/checkbox`.

## Changed

- `src/components/ui/checkbox.tsx`: Replaced `"radix-ui"` import with `Checkbox` from `"@base-ui/react/checkbox"` (`CheckboxPrimitive.Root.Props`). Added `inline-flex items-center justify-center` for the Base UI `<span>` root, and rewrote `disabled:*` -> `data-disabled:*` and `data-[state=checked]:*` -> `data-checked:*` while preserving `size-5`, `border-white/20`, and `Check` icon.
- `src/components/filters/filter-shared.tsx:114-118`: Split `checked={nodeState}` (`boolean | "indeterminate"`) into `checked={nodeState === true}` and `indeterminate={nodeState === "indeterminate"}`.
- `src/components/movement-filters.test.tsx:256-261`: Updated `getAttribute("data-state")` assertions to `hasAttribute("data-checked")`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/checkbox.tsx`): clean (0 matches).

## Left alone

- `src/lib/category-tree.ts` (`CategoryCheckState`): Kept `boolean | "indeterminate"` domain model unchanged and mapped it at the component boundary in `filter-shared.tsx`.

## Behavior changes

- Base UI `Checkbox.Root` renders a `<span>` with a hidden `<input type="checkbox">` instead of a `<button>`, and separates `indeterminate` into its own boolean prop.

## Verify by hand

- In `/egresos` category filter popover and mobile filter sheet, toggle parent and child categories; confirm partial parent selection shows the indeterminate indicator and checked state toggles cleanly.
