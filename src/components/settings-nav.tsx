"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Sparkles, Users, Wallet, type LucideIcon } from "lucide-react"

import { LinkPending } from "@/components/link-pending"
import { isRouteActive } from "@/lib/mobile-nav"
import type { SettingsNavGroup, SettingsNavIcon } from "@/lib/settings-nav"
import { cn } from "@/lib/utils"

const ICONS: Record<SettingsNavIcon, LucideIcon> = {
  wallet: Wallet,
  sparkles: Sparkles,
  users: Users,
}

export function SettingsNav({ groups }: { groups: SettingsNavGroup[] }) {
  const pathname = usePathname()
  const flatItems = groups.flatMap((group) => group.items)

  return (
    <>
      <nav
        aria-label="Secciones de ajustes"
        className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:hidden"
      >
        {flatItems.map((item) => {
          const active = isRouteActive(pathname, item.href)
          const Icon = ICONS[item.icon]
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-graphite bg-accent font-medium text-paper"
                  : "border-transparent bg-carbon/60 text-fog hover:text-mist",
              )}
            >
              <LinkPending className="inline-flex items-center gap-2">
                <Icon
                  className={cn(
                    "size-4 shrink-0 transition-colors",
                    active
                      ? "text-acid-lime dark:text-primary"
                      : "text-fog group-hover:text-mist",
                  )}
                  aria-hidden
                />
                <span>{item.label}</span>
              </LinkPending>
            </Link>
          )
        })}
      </nav>

      <aside className="hidden w-52 shrink-0 lg:sticky lg:top-[4.75rem] lg:block">
        <nav aria-label="Secciones de ajustes" className="flex flex-col gap-5">
          {groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label} className="flex flex-col gap-1">
              <p className="px-2.5 text-[11px] font-medium tracking-wide text-fog">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {group.items.map((item) => {
                  const active = isRouteActive(pathname, item.href)
                  const Icon = ICONS[item.icon]
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-accent font-medium text-paper"
                          : "text-fog hover:bg-accent/50 hover:text-mist",
                      )}
                    >
                      <LinkPending className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            "size-4 shrink-0 transition-colors",
                            active
                              ? "text-acid-lime dark:text-primary"
                              : "text-fog group-hover:text-acid-lime dark:group-hover:text-primary",
                          )}
                          aria-hidden
                        />
                        <span className="truncate">{item.label}</span>
                      </LinkPending>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  )
}
