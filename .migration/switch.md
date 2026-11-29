# switch

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/switch`.

## Changed

- `src/components/ui/switch.tsx`: Replaced `"radix-ui"` import with `Switch` from `"@base-ui/react/switch"` (`SwitchPrimitive.Root.Props`). Rewrote `data-[state=checked]:*` -> `data-checked:*` and `disabled:*` -> `data-disabled:*` (since Base UI `Switch.Root` renders a `<span>`). Preserved custom `h-5 w-9`, `bg-white/12`, `bg-paper` / `bg-void` thumb styling.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/switch.tsx`): clean (0 matches).

## Left alone

- `src/components/movement-form.tsx`: Uses `checked` and `onCheckedChange` with a boolean handler; no `asChild` or Radix-specific props used.

## Behavior changes

- Base UI `Switch.Root` renders a `<span>` + hidden `<input>` instead of `<button>`, and `onCheckedChange` passes `(checked, eventDetails)`.

## Verify by hand

- Open the movement creation/edit dialog and toggle switches (e.g., installments / paid toggle); verify thumb translation, track color, keyboard Space toggle, and focus ring.
