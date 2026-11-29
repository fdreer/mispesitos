# toggle

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/toggle`.

## Changed

- `src/components/ui/toggle.tsx`: Replaced `"radix-ui"` import with `Toggle` from `"@base-ui/react/toggle"` (`TogglePrimitive` callable component, `TogglePrimitive.Props`). Rewrote `data-[state=on]:bg-muted` -> `data-pressed:bg-muted` in `toggleVariants` while preserving `cursor-pointer`, `disabled:cursor-not-allowed`, and custom `outline` variant.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/toggle.tsx`): clean (0 matches).

## Left alone

- `src/components/ui/toggle-group.tsx`: Migrated separately in its own step.

## Behavior changes

- Data attribute changed from `data-state="on"|"off"` to `data-pressed` presence attribute (`aria-pressed` remains).

## Verify by hand

- Verify pressed/unpressed styling and disabled states on toggle buttons (exercised via `toggle-group` in `/cambios`).
