# alert-dialog

2026-11-29, golden pair (`base-nova` reference + user customization replay), migrated cleanly to `@base-ui/react/alert-dialog`.

## Changed

- `src/components/ui/alert-dialog.tsx`:
  - Replaced `"radix-ui"` import with `AlertDialog` from `"@base-ui/react/alert-dialog"`.
  - Mapped `AlertDialogOverlay` -> `AlertDialogPrimitive.Backdrop`, `AlertDialogContent` -> `AlertDialogPrimitive.Popup`, `AlertDialogCancel` -> `AlertDialogPrimitive.Close` (`render={<Button variant={variant} size={size} />}`), and `AlertDialogAction` -> plain `<Button data-slot="alert-dialog-action" ... />` matching `base-nova/alert-dialog.tsx`.
  - Preserved `bg-black/50`, `rounded-2xl`, `border-white/[0.08]`, `p-5`, `shadow-2xl shadow-black/60`, footer `-mx-5 -mb-5 ... px-5 py-4`, and `font-heading` on `AlertDialogTitle`.
- Consumer updates:
  - `src/components/access-manager.tsx:125-147`: Converted `AlertDialogTrigger` `asChild` -> `render`, and added controlled `confirmOpen` state so clicking `AlertDialogAction` closes the dialog cleanly.
  - `src/components/cards/statement-actions.tsx:381-403`: Converted `AlertDialogTrigger` `asChild` -> `render`, and added controlled `open` state so clicking `AlertDialogAction` closes the dialog cleanly.
  - `src/components/installment-paid-button.tsx:47-84`: Converted `AlertDialogTrigger` `asChild` -> `render`, and added controlled `unmarkOpen` state so clicking `AlertDialogAction` closes the dialog cleanly.
  - `src/components/delete-movement-button.tsx:36-38`: Called `onOpenChange(false)` in `handleConfirm` so the controlled delete confirmation closes when confirmed.
- Leftover scan (`git grep -n -E "radix-ui|@radix-ui|IconPlaceholder" src/components/ui/alert-dialog.tsx`): clean (0 matches).

## Left alone

- None.

## Behavior changes

- Base UI `AlertDialog` has no `Action` primitive; `AlertDialogAction` renders a plain `<Button>` and does not auto-close uncontrolled dialogs (handled explicitly in the 4 callers above).
- Base UI `AlertDialog` focuses the first tabbable element on open rather than defaulting specifically to `Cancel` (pass `initialFocus` on `AlertDialogContent` if `Cancel`-first focus is desired).

## Verify by hand

- Trigger confirmation dialogs for deleting a movement, unmarking an installment/statement as paid, and revoking user access; verify initial focus, Cancel closes without mutating, and Action executes and closes the dialog.
