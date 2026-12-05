import { cn } from "@/lib/utils"

type Props = {
  alt?: string
  className?: string
}

export function BrandMark({ alt = "Mis Pesitos", className }: Props) {
  return (
    <>
      <img
        src="/brand/mark.svg"
        alt={alt}
        className={cn("hidden dark:block", className)}
      />
      <img
        src="/brand/mark-light.svg"
        alt={alt}
        aria-hidden={alt === "" ? undefined : true}
        className={cn("block dark:hidden", className)}
      />
    </>
  )
}
