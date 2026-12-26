import { SettingsNav } from "@/components/settings-nav"
import { getSettingsNavGroups } from "@/lib/settings-nav"
import { requireUser } from "@/server/session"

export default async function AjustesLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  // El rol de la sesión alcanza para mostrar u ocultar el enlace en el menú.
  // La pantalla /ajustes/usuarios vuelve a validar permisos contra la base con `requireAdmin`.
  const groups = getSettingsNavGroups(user.role === "admin")

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-10">
      <SettingsNav groups={groups} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
