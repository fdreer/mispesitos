export type SettingsNavIcon = "wallet" | "sparkles" | "users"

export type SettingsNavGroupId = "general" | "admin"

export type SettingsNavItem = {
  id: string
  href: string
  label: string
  icon: SettingsNavIcon
  group: SettingsNavGroupId
  adminOnly?: boolean
}

export type SettingsNavGroup = {
  id: SettingsNavGroupId
  label: string
  items: SettingsNavItem[]
}

const GROUP_LABELS: Record<SettingsNavGroupId, string> = {
  general: "General",
  admin: "Administración",
}

const GROUP_ORDER: SettingsNavGroupId[] = ["general", "admin"]

export const SETTINGS_NAV_ITEMS: readonly SettingsNavItem[] = [
  {
    id: "saldo",
    href: "/ajustes/saldo",
    label: "Saldo",
    icon: "wallet",
    group: "general",
  },
  {
    id: "ia",
    href: "/ajustes/ia",
    label: "IA",
    icon: "sparkles",
    group: "general",
  },
  {
    id: "usuarios",
    href: "/ajustes/usuarios",
    label: "Usuarios",
    icon: "users",
    group: "admin",
    adminOnly: true,
  },
] as const

export function getSettingsNavGroups(isAdmin: boolean): SettingsNavGroup[] {
  const visible = SETTINGS_NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)
  return GROUP_ORDER.map((id) => ({
    id,
    label: GROUP_LABELS[id],
    items: visible.filter((item) => item.group === id),
  })).filter((group) => group.items.length > 0)
}
