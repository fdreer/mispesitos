"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { isNarrowViewport, useVisualViewport } from "@/hooks/use-visual-viewport"
import { XIcon } from "lucide-react"

const DialogDismissContext = React.createContext<(() => void) | undefined>(undefined)

function useDialogDismiss() {
  return React.useContext(DialogDismissContext)
}

function Dialog({
  actionsRef,
  ...props
}: DialogPrimitive.Root.Props) {
  const internalActionsRef = React.useRef<DialogPrimitive.Root.Actions | null>(null)
  const mergedActionsRef = React.useMemo<React.RefObject<DialogPrimitive.Root.Actions | null>>(
    () => ({
      get current() {
        return internalActionsRef.current
      },
      set current(value) {
        internalActionsRef.current = value
        if (actionsRef) actionsRef.current = value
      },
    }),
    [actionsRef],
  )
  const dismiss = React.useCallback(() => internalActionsRef.current?.close(), [])
  return (
    <DialogDismissContext value={dismiss}>
      <DialogPrimitive.Root data-slot="dialog" actionsRef={mergedActionsRef} {...props} />
    </DialogDismissContext>
  )
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/60 duration-100 sm:bg-black/50 sm:supports-backdrop-filter:backdrop-blur-[2px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  disableKeyboardAdjust = false,
  style,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  disableKeyboardAdjust?: boolean
  ref?: React.Ref<HTMLDivElement>
}) {
  const vv = useVisualViewport(!disableKeyboardAdjust)
  const centeredKeyboardStyle =
    !disableKeyboardAdjust && !style && vv !== null && isNarrowViewport()
      ? {
          top: vv.offsetTop + vv.height / 2,
          maxHeight: Math.max(200, vv.height - 24),
        }
      : undefined

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        style={style ?? centeredKeyboardStyle}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-2xl border border-foreground/[0.08] bg-popover p-5 text-sm text-popover-foreground shadow-2xl shadow-black/60 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                sound="cancel"
                className="absolute top-2 right-2 z-10 size-9 sm:size-7"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-5 -mb-5 flex flex-col-reverse gap-2 rounded-b-2xl border-t border-foreground/[0.06] px-5 py-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-[15px] leading-none font-medium text-paper",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  useDialogDismiss,
}
