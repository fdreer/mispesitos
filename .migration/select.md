# select

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/select`.

## Changed

- `src/components/ui/select.tsx`:
  - Replaced `"radix-ui"` import with `Select` from `"@base-ui/react/select"`.
  - Switched `Select` to `const Select = SelectPrimitive.Root`, `SelectValue` to `SelectPrimitive.Value.Props`, `SelectTrigger` icon from `asChild` to `render={<ChevronDownIcon ... />}`, and `SelectLabel` to `SelectPrimitive.GroupLabel`.
  - Restructured `SelectContent` to `SelectPrimitive.Portal > SelectPrimitive.Positioner > SelectPrimitive.Popup` with `SelectScrollUpButton` (`ScrollUpArrow`), `SelectPrimitive.List`, and `SelectScrollDownButton` (`ScrollDownArrow`). Replaced `position` prop with `alignItemWithTrigger = true`, forwarded `align`, `alignOffset`, `side`, `sideOffset`, `alignItemWithTrigger` to `Positioner`, and rewrote `--radix-select-*` CSS vars to `--available-height`, `--anchor-width`, and `--transform-origin`.
  - Reordered `SelectItem` to `ItemText` before `ItemIndicator` (`render={<span ... />}`). Preserved `bg-obsidian`, `border-white/[0.06]`, `bg-white/[0.04]`, `cursor-pointer`, and custom trigger heights (`h-9` / `h-7`).
- `src/components/settings-form.tsx:105-110`: Added `items={{ blue: "Blue", oficial: "Oficial", mep: "MEP" }}` on `<Select>` so `<SelectValue />` renders localized labels instead of raw values.
- `src/components/movement-filters.tsx:392,429,495` & `src/components/filters/mobile-filters-sheet.tsx:328,359,386`: Guarded `onValueChange` callbacks against `null` (`v && ...`) for Base UI's widened `(value: Value | null, eventDetails)` signature.
- `src/components/settings-form.test.tsx:86-90` & `src/components/movement-filters.test.tsx:268-288,317-319`: Dispatched `fireEvent.pointerDown` before `fireEvent.click` on `SelectItem` in jsdom because Base UI `Select.Item` requires `pointerDown` (or highlight) to distinguish real clicks from phantom clicks under `alignItemWithTrigger`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/select.tsx`): clean (0 matches).

## Left alone

- None.

## Behavior changes

- `Select.Value` renders raw values unless `items` is passed on `Select.Root` or explicit children are provided (`settings-form.tsx` updated with `items`; filter selects already provided explicit children).
- `Select.Root` `onValueChange` widens `value` to `Value | null`.
- `Select.Item` ignores synthetic clicks without `pointerDown` when unhighlighted (`alignItemWithTrigger`).

## Verify by hand

- Open selects in `/ajustes` (dollar reference), `/egresos` filter bar, and mobile filter sheet; verify label display, item alignment with trigger, keyboard navigation + typeahead, and scroll arrows.
