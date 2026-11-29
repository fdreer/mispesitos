# button

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/button`.

## Changed

- `src/components/ui/button.tsx`: Replaced `Slot` from `"radix-ui"` and `asChild` prop with `ButtonPrimitive` from `"@base-ui/react/button"` (`ButtonPrimitive.Props`), preserving `data-variant`, `data-size`, custom colors, `pill` variant, custom sizes, `cursor-pointer`, and `disabled:cursor-not-allowed`.
- `src/components/ui/pagination.tsx`: Removed `<Button asChild>` wrapping `<Link>`; switched `PaginationLink` to render `<Link className={cn(buttonVariants(...), className)}>` directly so pagination links retain semantic `role="link"` instead of Base UI Button's `role="button"`.
- `src/components/dashboard/quick-pay.tsx:352`: Replaced `<Button asChild size="sm" variant="ghost">` wrapping `<Link>` with `<Link className={cn(buttonVariants({ size: "sm", variant: "ghost" }), "text-muted-foreground")}>`.
- `src/components/movement-list.tsx:294`: Replaced `<Button asChild variant="outline">` wrapping `<Link>` with `<Link className={buttonVariants({ variant: "outline" })}>`.
- `src/components/reports/pnl-report.tsx:446`: Replaced `<Button asChild variant="outline" size="sm">` wrapping `<Link>` with `<Link className={buttonVariants({ variant: "outline", size: "sm" })}>`.
- `src/components/ui/dialog.tsx`, `src/components/ui/sheet.tsx`, `src/components/ui/alert-dialog.tsx`: Updated internal `<Button asChild>` compositions to Base UI `render={<Button ... />}`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/button.tsx`): clean (0 matches).

## Left alone

- `src/components/ui/calendar.tsx`: Uses `buttonVariants` and `<Button>` directly without `asChild`; left untouched (`react-day-picker` wrapper).
- `src/app/(app)/tarjetas/[cardId]/page.tsx`: Already uses `buttonVariants` on `<Link>`.

## Behavior changes

- `ButtonPrimitive` from `@base-ui/react/button` enforces `role="button"` when `nativeButton={false}` is used with non-button elements (`<a>`). Navigation links styled as buttons (`pagination.tsx`, `quick-pay.tsx`, `movement-list.tsx`, `pnl-report.tsx`) were therefore switched to `buttonVariants` on `<Link>` to preserve native `role="link"`.

## Verify by hand

- Click primary, outline, ghost, destructive, and `pill` buttons; verify hover, focus-visible ring, active `translate-y-px`, and disabled cursor/opacity.
- Click pagination links and "Limpiar filtros" / "Ver" links; verify they navigate as normal `<a>` links (middle-click / screen-reader link role).
