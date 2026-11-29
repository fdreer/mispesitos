# label

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to native `<label>`.

## Changed

- `src/components/ui/label.tsx`: Removed `LabelPrimitive` import from `"radix-ui"`; replaced `<LabelPrimitive.Root>` with native `<label>` typed as `React.ComponentProps<"label">`. Preserved custom `text-xs leading-none font-normal text-muted-foreground` styling and `select-none` / disabled peer/group variants.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/label.tsx`): clean (0 matches).

## Left alone

- All `Label` consumers (`access-manager.tsx`, `auth-form.tsx`, `cards/card-dialog.tsx`, `cards/statement-actions.tsx`, `category-dialog.tsx`, `exchange-form.tsx`, `filters/amount-filter-popover.tsx`, `filters/mobile-filters-sheet.tsx`, `filters/period-filter-popover.tsx`, `movement-filters.tsx`, `movement-form.tsx`, `settings-form.tsx`): No `asChild` usages existed; left untouched.

## Behavior changes

None (`select-none` is already applied in the wrapper class list).

## Verify by hand

- Click labels in forms (`settings-form`, `movement-form`, `auth-form`, filter popovers) and verify focus moves to the associated input/trigger and double-clicking does not select label text.
