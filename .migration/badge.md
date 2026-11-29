# badge

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/use-render` + `@base-ui/react/merge-props`.

## Changed

- `src/components/ui/badge.tsx`: Replaced `Slot` from `"radix-ui"` and `asChild` with `useRender` (`@base-ui/react/use-render`) and `mergeProps` (`@base-ui/react/merge-props`), using `useRender.ComponentProps<"span">` and `state: { slot: "badge", variant }`. Preserved custom `rounded-md` shape and `success`, `warning`, `secondary`, and `destructive` variants.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/badge.tsx`): clean (0 matches).

## Left alone

- `src/components/category-badge.tsx`, `src/components/status-badge.tsx`, `src/components/cards/statement-status.tsx`, `src/app/(app)/ajustes/usuarios/page.tsx`, `src/app/(app)/cambios/page.tsx`, `src/app/(app)/tarjetas/[cardId]/page.tsx`: None used `asChild`; all continue working without changes.

## Behavior changes

None.

## Verify by hand

- Check category, status, and statement badges across `/dashboard`, `/egresos`, `/ingresos`, `/cambios`, `/tarjetas/[cardId]`, and `/ajustes/usuarios` to confirm colors, rounding, and typography match baseline.
