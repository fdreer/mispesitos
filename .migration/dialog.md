# dialog

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/dialog`.

## Changed

- `src/components/ui/dialog.tsx`:
  - Replaced `"radix-ui"` import with `Dialog` from `"@base-ui/react/dialog"`.
  - Preserved `DialogDismissContext` and `useDialogDismiss()`, backed by Base UI `actionsRef.current?.close()` (merged with any caller `actionsRef`) so programmatic dismissal works for both controlled and uncontrolled dialogs.
  - Mapped `DialogOverlay` -> `DialogPrimitive.Backdrop`, `DialogContent` -> `DialogPrimitive.Popup` (preserving `useVisualViewport()` / `centeredKeyboardStyle`, `ref` prop support for `MovementSheetContent`, `border-white/[0.08]`, `p-5`, and `shadow-2xl shadow-black/60`), and close buttons from `asChild` -> `render={<Button ... />}`.
  - Preserved `DialogTitle` custom `font-heading text-[15px] leading-none font-medium text-paper` and `DialogFooter` custom `-mx-5 -mb-5 ... rounded-b-2xl border-t border-white/[0.06] px-5 py-4`.
- `src/components/movement-form-dialog.tsx:131`: Converted `<DialogTrigger asChild>` to `<DialogTrigger render={<Button type="button" />} />`.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/dialog.tsx`): clean (0 matches).

## Left alone

- `src/components/cards/card-dialog.tsx`, `src/components/cards/statement-actions.tsx` (PayStatementDialog/StatementDatesDialog), `src/components/category-dialog.tsx`, `src/components/quick-add-sheet.tsx`, `src/components/category-picker.tsx`: None used `DialogTrigger asChild` or Radix-specific Dialog props; `category-picker.tsx` Escape capture on `window` and `[data-slot="dialog-content"]` lookup continue working as verified by tests.

## Behavior changes

- `Dialog.Root` `onOpenChange` receives `(open, eventDetails)`.
- `useDialogDismiss()` now works on uncontrolled dialogs too via `actionsRef.current?.close()`.

## Verify by hand

- Open movement creation/edit dialog, category dialog, card dialog, and statement payment dialog on desktop and mobile viewport; test swipe-to-dismiss on mobile bottom sheet, Escape key closing `CategoryPicker` without closing parent dialog, and focus return to trigger on close.
