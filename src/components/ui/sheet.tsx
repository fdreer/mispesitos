"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useSheetSwipeDismiss } from "@/hooks/use-sheet-swipe-dismiss"
import { useVisualViewport } from "@/hooks/use-visual-viewport"
import { XIcon } from "lucide-react"

const SheetDismissContext = React.createContext<(() => void) | undefined>(undefined)

function Sheet({
  actionsRef,
  ...props
}: SheetPrimitive.Root.Props) {
  const internalActionsRef = React.useRef<SheetPrimitive.Root.Actions | null>(null)
  const mergedActionsRef = React.useMemo<React.RefObject<SheetPrimitive.Root.Actions | null>>(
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
    <SheetDismissContext value={dismiss}>
      <SheetPrimitive.Root data-slot="sheet" actionsRef={mergedActionsRef} {...props} />
    </SheetDismissContext>
  )
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-[2px]",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  style,
  ref,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
  ref?: React.Ref<HTMLDivElement>
}) {
  const localRef = React.useRef<HTMLDivElement>(null)
  const contextDismiss = React.useContext(SheetDismissContext)
  const vv = useVisualViewport(side === "bottom")
  const bottomKeyboardStyle =
    side === "bottom" && !style && vv !== null
      ? {
          bottom: vv.keyboardInset,
          maxHeight: Math.max(220, vv.height - 12),
        }
      : undefined

  const swipeRef = useSheetSwipeDismiss({
    enabled: side === "bottom",
    onDismiss: () => {
      if (contextDismiss) {
        contextDismiss()
      } else {
        localRef.current?.querySelector<HTMLElement>('[data-slot="sheet-close"]')?.click()
      }
    },
  })

  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node
      swipeRef(node)
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref, swipeRef],
  )

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        ref={setRef}
        data-slot="sheet-content"
        data-side={side}
        data-sheet-root={side === "bottom" ? "" : undefined}
        data-keyboard-open={bottomKeyboardStyle ? "" : undefined}
        style={style ?? bottomKeyboardStyle}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                sound="cancel"
                className="absolute top-2.5 right-2.5 z-10 size-9 sm:size-7"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
