import { redirect } from "next/navigation"

import { buildMovementsRedirectUrl } from "@/lib/movement-routes"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function IngresosPage({ searchParams }: Props) {
  redirect(buildMovementsRedirectUrl("income", await searchParams))
}
