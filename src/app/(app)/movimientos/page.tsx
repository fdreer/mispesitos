import { MovementScreen } from "@/components/movement-screen"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function MovimientosPage({ searchParams }: Props) {
  return <MovementScreen searchParams={await searchParams} />
}
