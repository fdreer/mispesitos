import { redirect } from "next/navigation"

import { buildMovementsRedirectUrl } from "@/lib/movement-routes"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function EgresosPage({ searchParams }: Props) {
  redirect(buildMovementsRedirectUrl("expense", await searchParams))
}
