# popover

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/popover`.

## Changed

- `src/components/ui/popover.tsx`:
  - Replaced `"radix-ui"` import with `Popover` from `"@base-ui/react/popover"`.
  - Restructured `PopoverContent` to `PopoverPrimitive.Portal > PopoverPrimitive.Positioner > PopoverPrimitive.Popup`, declaring/destructuring/forwarding `align`, `alignOffset`, `side`, `sideOffset`, and custom `collisionPadding = 8` to `Positioner` (`className="isolate z-50"`).
  - Rewrote `--radix-popover-content-transform-origin` to `--transform-origin`; preserved `bg-obsidian`, `border-white/[0.06]`, `shadow-lg shadow-black/40`, and `rounded-xl`.
  - Updated `PopoverTitle` and `PopoverDescription` to `PopoverPrimitive.Title` and `PopoverPrimitive.Description`.
  - Converted `PopoverAnchor` to an inert `<div data-slot="popover-anchor" {...props} />` passthrough (Base UI has no `Anchor` part).
- Consumer `asChild` -> `render` conversions (`PopoverTrigger`): `src/components/dashboard/quick-pay.tsx:255`, `src/components/date-field.tsx:42`, `src/components/filters/amount-filter-popover.tsx:56`, `src/components/filters/filter-chips.tsx:54`, `src/components/filters/filter-panel.tsx:68`, `src/components/filters/filter-rules.tsx:260`, `src/components/filters/period-filter-popover.tsx:120`, `src/components/installment-paid-button.tsx:112`, `src/components/movement-cells.tsx:235,290,596`, `src/components/movement-filters.tsx:325`.
- Consumer class rewrites: `src/components/dashboard/quick-pay.tsx:261` (`sm:data-[state=open]:opacity-100` -> `sm:data-popup-open:opacity-100`) and `src/components/movement-cells.tsx:36` (`data-[state=open]:bg-white/[0.06]` -> `data-popup-open:bg-white/[0.06]`).
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/popover.tsx`): clean (0 matches).

## Left alone

- `src/components/info-hint.tsx`: Uses `Popover` without `asChild` or Radix-specific props.
- `src/components/category-picker.tsx`: Custom inline/portal combobox (does not use `Popover`).

## Behavior changes

- `PopoverAnchor` is now an inert `<div>` passthrough (no positioning anchor effect; unused in app code). Use `Positioner` `anchor` prop if an external anchor is ever needed.
- `Popover.Trigger` exposes `data-popup-open` instead of `data-state="open"`.

## Verify by hand

- Open date pickers, category/amount/period filter popovers, inline table cell popovers (`movement-cells.tsx`), and `quick-pay` date popovers; verify positioning, collision padding, hover-reveal trigger visibility when open, and Escape/outside-click dismissal.
