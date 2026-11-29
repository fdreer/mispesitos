# sheet

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/dialog`.

## Changed

- `src/components/ui/sheet.tsx`:
  - Replaced `"radix-ui"` import with `Dialog as SheetPrimitive` from `"@base-ui/react/dialog"`.
  - Preserved `SheetDismissContext` backed by Base UI `actionsRef.current?.close()` (merged with caller `actionsRef`), `useSheetSwipeDismiss`, `useVisualViewport(side === "bottom")`, `data-sheet-root`, `data-keyboard-open`, `bottomKeyboardStyle`, and `ref` forwarding.
  - Mapped `SheetOverlay` -> `SheetPrimitive.Backdrop` and `SheetContent` -> `SheetPrimitive.Popup`, migrating enter/exit slide animations to Base UI `data-starting-style` / `data-ending-style` with per-`data-[side=...]` translate offsets matching `base-nova/sheet.tsx` while preserving `bg-black/50` backdrop, `backdrop-blur-[2px]`, and `top-2.5 right-2.5 z-10 size-9 sm:size-7` close button (`render={<Button ... />}`).
- `src/components/app-sidebar.tsx:237`: Converted `<SheetTrigger asChild>` to `<SheetTrigger render={<button ... />} />`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/sheet.tsx`): clean (0 matches).

## Left alone

- `src/components/filters/mobile-filters-sheet.tsx`: Uses `Sheet` without `asChild` (controlled `open`/`onOpenChange`); left untouched.

## Behavior changes

- Sheet overlay and slide animations now use CSS transitions (`data-starting-style` / `data-ending-style`) instead of `tw-animate-css` keyframe classes (`animate-in`/`animate-out`).

## Verify by hand

- On mobile viewport, open the bottom navigation drawer ("Más" in `app-sidebar`) and the mobile filters sheet (`mobile-filters-sheet`); verify slide-in/slide-out transitions, downward swipe-to-dismiss, visualViewport keyboard adjustment, and focus restoration.
