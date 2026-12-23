"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState, type MouseEvent } from "react"
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  Clock,
  Coins,
  CreditCard,
  House,
  List,
  LogOut,
  MoreHorizontal,
  Plus,
  Settings,
  Tags,
} from "lucide-react"

import { signOut } from "@/auth-client"
import { BrandMark } from "@/components/brand-mark"
import { LinkPending } from "@/components/link-pending"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { playSound } from "@/lib/click-sound"
import { isMoreMenuActive, isRouteActive, openQuickAddSheet } from "@/lib/mobile-nav"
import { toggleSidebar, useSidebarExpanded } from "@/lib/sidebar-state"
import { cn } from "@/lib/utils"

const PRIMARY_LINKS = [
  { href: "/dashboard", label: "Inicio", icon: House },
  { href: "/informes", label: "Informes", icon: BarChart3 },
] as const

const MOVEMENT_SUB_LINKS = [
  { href: "/movimientos?tipo=income", label: "Ingresos", icon: ArrowDownLeft, matchKey: "income" },
  { href: "/movimientos?tipo=expense", label: "Gastos", icon: ArrowUpRight, matchKey: "expense" },
  { href: "/movimientos?status=pending", label: "Pendientes", icon: Clock, matchKey: "pending" },
] as const

const FINANCE_LINKS = [
  { href: "/tarjetas", label: "Tarjetas", icon: CreditCard },
  { href: "/cambios", label: "Cambios", icon: ArrowLeftRight },
  { href: "/categorias", label: "Categorías", icon: Tags },
] as const

const MORE_LINKS = [
  { href: "/tarjetas", label: "Tarjetas", icon: CreditCard },
  { href: "/cambios", label: "Cambios", icon: ArrowLeftRight },
  { href: "/categorias", label: "Categorías", icon: Tags },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
]

function MobileBrand() {
  return (
    <div className="flex items-center gap-2 overflow-hidden">
      <BrandMark alt="Mis Pesitos" className="h-7 w-auto shrink-0" />
      <span className="font-heading text-sm font-medium text-paper">Mis Pesitos</span>
    </div>
  )
}

function navItemClass(active: boolean) {
  return cn(
    "group flex h-8 cursor-pointer items-center gap-2.5 overflow-hidden rounded-md px-[11px] text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active
      ? "bg-accent font-medium text-paper"
      : "text-fog hover:bg-accent/50 hover:text-paper",
  )
}

function navIconClass(active: boolean) {
  return cn(
    "size-4 shrink-0 transition-colors",
    active
      ? "text-acid-lime dark:text-primary"
      : "text-fog group-hover:text-acid-lime dark:group-hover:text-primary",
  )
}

function CollapsedTooltip({
  expanded,
  label,
  children,
}: {
  expanded: boolean
  label: string
  children: React.ReactElement
}) {
  if (expanded) return children
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

function DesktopNavLinksInner({
  pathname,
  expanded,
}: {
  pathname: string
  expanded: boolean
}) {
  const searchParams = useSearchParams()
  const [movementsOpen, setMovementsOpen] = useState(true)
  const [financesOpen, setFinancesOpen] = useState(true)

  const onMovementsRoute = isRouteActive(pathname, "/movimientos")
  const tipo = searchParams.get("tipo")
  const status = searchParams.get("status")

  const activeMovementKey = !onMovementsRoute
    ? null
    : tipo === "income"
      ? "income"
      : tipo === "expense"
        ? "expense"
        : status === "pending"
          ? "pending"
          : "all"

  const allMovementsActive = expanded
    ? activeMovementKey === "all"
    : onMovementsRoute

  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-4 px-2">
      <div role="group" aria-label="Principal" className="flex flex-col gap-0.5">
        {PRIMARY_LINKS.map((link) => {
          const active = isRouteActive(pathname, link.href)
          const Icon = link.icon
          return (
            <CollapsedTooltip key={link.href} expanded={expanded} label={link.label}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={navItemClass(active)}
              >
                <LinkPending className="flex min-w-0 items-center gap-2.5">
                  <Icon className={navIconClass(active)} />
                  <span
                    className={cn(
                      "truncate transition-opacity duration-200 ease-out",
                      expanded ? "opacity-100 delay-75" : "opacity-0",
                    )}
                  >
                    {link.label}
                  </span>
                </LinkPending>
              </Link>
            </CollapsedTooltip>
          )
        })}
      </div>

      <div role="group" aria-label="Movimientos" className="flex flex-col gap-0.5">
        {expanded && (
          <button
            type="button"
            onClick={() => setMovementsOpen((open) => !open)}
            aria-expanded={movementsOpen}
            className="mb-0.5 flex cursor-pointer items-center gap-1 px-[11px] py-1 text-[11px] font-medium tracking-wide text-fog transition-colors hover:text-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Movimientos</span>
            <ChevronDown
              className={cn(
                "size-3 shrink-0 transition-transform duration-200",
                !movementsOpen && "-rotate-90",
              )}
            />
          </button>
        )}

        {(!expanded || movementsOpen) && (
          <>
            <CollapsedTooltip expanded={expanded} label="Movimientos">
              <Link
                href="/movimientos"
                aria-current={allMovementsActive ? "page" : undefined}
                className={navItemClass(allMovementsActive)}
              >
                <LinkPending className="flex min-w-0 items-center gap-2.5">
                  <Coins className={navIconClass(allMovementsActive)} />
                  <span
                    className={cn(
                      "truncate transition-opacity duration-200 ease-out",
                      expanded ? "opacity-100 delay-75" : "opacity-0",
                    )}
                  >
                    Todos
                  </span>
                </LinkPending>
              </Link>
            </CollapsedTooltip>

            {expanded && (
              <div className="relative ml-[19px] mt-0.5 flex flex-col gap-0.5 pl-3">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-4 left-0 w-px bg-graphite"
                />
                {MOVEMENT_SUB_LINKS.map((sub) => {
                  const active = activeMovementKey === sub.matchKey
                  const Icon = sub.icon
                  return (
                    <div key={sub.href} className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 -left-3 h-4 w-3 rounded-bl-md border-b border-l border-graphite"
                      />
                      <Link
                        href={sub.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(navItemClass(active), "h-7.5 px-2.5")}
                      >
                        <LinkPending className="flex min-w-0 items-center gap-2">
                          <Icon className={cn(navIconClass(active), "size-3.5")} />
                          <span className="truncate">{sub.label}</span>
                        </LinkPending>
                      </Link>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      <div role="group" aria-label="Finanzas" className="flex flex-col gap-0.5">
        {expanded && (
          <button
            type="button"
            onClick={() => setFinancesOpen((open) => !open)}
            aria-expanded={financesOpen}
            className="mb-0.5 flex cursor-pointer items-center gap-1 px-[11px] py-1 text-[11px] font-medium tracking-wide text-fog transition-colors hover:text-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Finanzas</span>
            <ChevronDown
              className={cn(
                "size-3 shrink-0 transition-transform duration-200",
                !financesOpen && "-rotate-90",
              )}
            />
          </button>
        )}

        {(!expanded || financesOpen) &&
          FINANCE_LINKS.map((link) => {
            const active = isRouteActive(pathname, link.href)
            const Icon = link.icon
            return (
              <CollapsedTooltip key={link.href} expanded={expanded} label={link.label}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={navItemClass(active)}
                >
                  <LinkPending className="flex min-w-0 items-center gap-2.5">
                    <Icon className={navIconClass(active)} />
                    <span
                      className={cn(
                        "truncate transition-opacity duration-200 ease-out",
                        expanded ? "opacity-100 delay-75" : "opacity-0",
                      )}
                    >
                      {link.label}
                    </span>
                  </LinkPending>
                </Link>
              </CollapsedTooltip>
            )
          })}
      </div>
    </nav>
  )
}

function DesktopNavLinks(props: { pathname: string; expanded: boolean }) {
  return (
    <Suspense fallback={null}>
      <DesktopNavLinksInner {...props} />
    </Suspense>
  )
}

type Props = {
  onQuickAdd?: () => void
}

export function AppSidebar({ onQuickAdd }: Props = {}) {
  const pathname = usePathname()
  const [pending, setPending] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [optimisticPath, setOptimisticPath] = useState<{
    from: string
    to: string
  } | null>(null)
  const expanded = useSidebarExpanded()

  const displayPathname =
    optimisticPath && optimisticPath.from === pathname ? optimisticPath.to : pathname

  function handleNavClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
    if (
      isRouteActive(displayPathname, href) ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return
    }
    setOptimisticPath({ from: pathname, to: href })
  }

  const [lastPathname, setLastPathname] = useState(pathname)
  if (pathname !== lastPathname) {
    setLastPathname(pathname)
    setMoreOpen(false)
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        const target = e.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
          return
        }
        e.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  async function handleSignOut() {
    setPending(true)
    const result = await signOut()
    setPending(false)
    if (result.error) return
    setMoreOpen(false)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- SEC-06: recarga completa para descartar el Router Cache tras cerrar sesión
    window.location.assign("/login")
  }

  const salir = pending ? "Saliendo…" : "Salir"
  const cerrarSesion = pending ? "Saliendo…" : "Cerrar sesión"
  const dashboardActive = isRouteActive(displayPathname, "/dashboard")
  const movementsActive = isRouteActive(displayPathname, "/movimientos")
  const reportsActive = isRouteActive(displayPathname, "/informes")
  const moreActive = isMoreMenuActive(displayPathname)

  const activeMobileIndex = moreOpen
    ? 4
    : dashboardActive
      ? 0
      : movementsActive
        ? 1
        : reportsActive
          ? 3
          : moreActive
            ? 4
            : -1

  function handleQuickAdd() {
    playSound("click")
    if (onQuickAdd) {
      onQuickAdd()
    } else {
      openQuickAddSheet()
    }
  }

  return (
    <>
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 rounded-t-[24px] border-t border-graphite/70 bg-carbon/95 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] backdrop-blur-md pb-[env(safe-area-inset-bottom)] dark:shadow-[0_-8px_28px_rgba(0,0,0,0.45)] lg:hidden"
      >
        <div className="relative mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-1.5">
          <div
            aria-hidden="true"
            data-testid="mobile-nav-indicator"
            data-active-index={activeMobileIndex}
            className={cn(
              "pointer-events-none absolute inset-y-0 left-1.5 w-[calc((100%-0.75rem)/5)] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none",
              activeMobileIndex === -1 ? "opacity-0" : "opacity-100",
            )}
            style={{
              transform: `translateX(${Math.max(activeMobileIndex, 0) * 100}%)`,
            }}
          >
            <div className="mx-auto h-[3px] w-7 rounded-b-full bg-acid-lime dark:bg-primary" />
          </div>

          <Link
            href="/dashboard"
            aria-current={dashboardActive ? "page" : undefined}
            onClick={(e) => handleNavClick(e, "/dashboard")}
            className={cn(
              "relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] transition-colors",
              dashboardActive
                ? "font-semibold text-acid-lime dark:text-primary"
                : "font-medium text-fog hover:text-mist",
            )}
          >
            <LinkPending className="flex flex-col items-center justify-center gap-0.5">
              <House className={cn("size-5 shrink-0 transition-transform duration-200", dashboardActive && "scale-105")} />
              <span>Inicio</span>
            </LinkPending>
          </Link>

          <Link
            href="/movimientos"
            aria-current={movementsActive ? "page" : undefined}
            onClick={(e) => handleNavClick(e, "/movimientos")}
            className={cn(
              "relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] transition-colors",
              movementsActive
                ? "font-semibold text-acid-lime dark:text-primary"
                : "font-medium text-fog hover:text-mist",
            )}
          >
            <LinkPending className="flex flex-col items-center justify-center gap-0.5">
              <List className={cn("size-5 shrink-0 transition-transform duration-200", movementsActive && "scale-105")} />
              <span>Movs</span>
            </LinkPending>
          </Link>

          <div className="relative z-10 flex items-center justify-center">
            <button
              type="button"
              onClick={handleQuickAdd}
              aria-label="Cargar movimiento"
              className="-mt-7 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-carbon shadow-[0_6px_20px_rgba(216,235,20,0.45)] transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:shadow-[0_6px_20px_rgba(228,242,34,0.3)]"
            >
              <Plus className="size-6 stroke-[2.5]" />
            </button>
          </div>

          <Link
            href="/informes"
            aria-current={reportsActive ? "page" : undefined}
            onClick={(e) => handleNavClick(e, "/informes")}
            className={cn(
              "relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] transition-colors",
              reportsActive
                ? "font-semibold text-acid-lime dark:text-primary"
                : "font-medium text-fog hover:text-mist",
            )}
          >
            <LinkPending className="flex flex-col items-center justify-center gap-0.5">
              <BarChart3 className={cn("size-5 shrink-0 transition-transform duration-200", reportsActive && "scale-105")} />
              <span>Informes</span>
            </LinkPending>
          </Link>

          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger
              render={
                <button
                  type="button"
                  aria-expanded={moreOpen}
                  className={cn(
                    "relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] transition-colors",
                    moreActive || moreOpen
                      ? "font-semibold text-acid-lime dark:text-primary"
                      : "font-medium text-fog hover:text-mist",
                  )}
                />
              }
            >
              <MoreHorizontal className={cn("size-5 shrink-0 transition-transform duration-200", (moreActive || moreOpen) && "scale-105")} />
              <span>Más</span>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="gap-0 rounded-t-2xl border-t border-graphite bg-carbon p-0 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              {moreOpen && (
                <>
                  <div data-sheet-handle="" className="shrink-0 touch-none select-none">
                    <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-smoke" />
                    <SheetHeader className="border-b border-graphite px-4 py-3">
                      <SheetTitle className="flex items-center gap-2 text-sm">
                        <MobileBrand />
                      </SheetTitle>
                      <SheetDescription className="sr-only">
                        Otras secciones y opciones de cuenta
                      </SheetDescription>
                    </SheetHeader>
                  </div>
                  <div className="flex flex-col gap-0.5 p-2">
                    {MORE_LINKS.map((link) => {
                      const active = isRouteActive(pathname, link.href)
                      const Icon = link.icon
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          onClick={(e) => {
                            handleNavClick(e, link.href)
                            setMoreOpen(false)
                          }}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "group flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors",
                            active
                              ? "bg-accent text-paper"
                              : "text-mist hover:bg-primary/20 hover:text-paper dark:hover:bg-primary/12",
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-4 shrink-0 transition-colors",
                              active
                                ? "text-acid-lime dark:text-primary"
                                : "text-fog group-hover:text-acid-lime dark:group-hover:text-primary",
                            )}
                          />
                          <span>{link.label}</span>
                        </Link>
                      )
                    })}
                    <Separator className="my-1.5" />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={handleSignOut}
                      disabled={pending}
                      className="h-11 w-full justify-start gap-3 px-3 text-sm text-fog hover:text-paper"
                    >
                      <LogOut className="size-4 shrink-0" />
                      {salir}
                    </Button>
                  </div>
                </>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </nav>

      <TooltipProvider>
        <aside
          data-expanded={expanded}
          className={cn(
            "sticky top-0 z-30 hidden h-screen shrink-0 self-start flex-col overflow-hidden border-r border-graphite bg-carbon transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] lg:flex",
            expanded ? "w-48" : "w-14",
          )}
        >
          <div className="flex h-12 shrink-0 items-center px-2">
            <CollapsedTooltip expanded={expanded} label="Mis Pesitos">
              <Link
                href="/dashboard"
                className="flex h-8 min-w-0 items-center gap-2.5 overflow-hidden rounded-md px-[11px] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex w-4 shrink-0 items-center justify-center">
                  <BrandMark alt="Mis Pesitos" className="h-[22px] w-auto max-w-none shrink-0" />
                </span>
                <span
                  aria-hidden={!expanded}
                  className={cn(
                    "truncate font-heading text-sm font-semibold tracking-tight whitespace-nowrap text-paper transition-opacity duration-200 ease-out",
                    expanded ? "opacity-100 delay-75" : "pointer-events-none opacity-0",
                  )}
                >
                  Mis Pesitos
                </span>
              </Link>
            </CollapsedTooltip>
          </div>

          <div className="flex-1 overflow-x-hidden overflow-y-auto pt-2 pb-3">
            <DesktopNavLinks pathname={pathname} expanded={expanded} />
          </div>

          <div className="shrink-0 flex flex-col gap-0.5 border-t border-graphite/60 p-2">
            <CollapsedTooltip expanded={expanded} label="Ajustes">
              <Link
                href="/ajustes"
                aria-current={isRouteActive(pathname, "/ajustes") ? "page" : undefined}
                className={navItemClass(isRouteActive(pathname, "/ajustes"))}
              >
                <LinkPending className="flex min-w-0 items-center gap-2.5">
                  <Settings className={navIconClass(isRouteActive(pathname, "/ajustes"))} />
                  <span
                    className={cn(
                      "truncate transition-opacity duration-200 ease-out",
                      expanded ? "opacity-100 delay-75" : "opacity-0",
                    )}
                  >
                    Ajustes
                  </span>
                </LinkPending>
              </Link>
            </CollapsedTooltip>
            <CollapsedTooltip expanded={expanded} label={cerrarSesion}>
              <Button
                type="button"
                variant="ghost"
                onClick={handleSignOut}
                disabled={pending}
                aria-label={cerrarSesion}
                className="h-8 w-full cursor-pointer justify-start gap-2.5 overflow-hidden rounded-md px-[11px] text-[13px] font-normal whitespace-nowrap text-fog transition-colors hover:bg-coral-red/10 hover:text-coral-red"
              >
                <LogOut className="size-4 shrink-0" />
                <span
                  className={cn(
                    "truncate transition-opacity duration-200 ease-out",
                    expanded ? "opacity-100 delay-75" : "opacity-0",
                  )}
                >
                  {cerrarSesion}
                </span>
              </Button>
            </CollapsedTooltip>
          </div>
        </aside>
      </TooltipProvider>
    </>
  )
}
