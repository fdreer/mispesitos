import Link from "next/link"
import { AlertCircle } from "lucide-react"

import { BrandMark } from "@/components/brand-mark"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { isPrivacyPageEnabled } from "@/server/privacy"

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  const showPrivacyLink = isPrivacyPageEnabled()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col items-center justify-center gap-5 px-4 py-8">
      <Card className="w-full gap-0 border border-border/80 bg-card py-0 shadow-hairline">
        <CardHeader className="gap-0 px-6 pt-7 pb-5 text-center sm:px-8">
          <div className="flex flex-col items-center gap-3.5">
            <BrandMark alt="Mis Pesitos" className="h-10 w-auto" />
            <div className="space-y-1.5">
              <h1 className="text-[1.375rem] leading-tight font-semibold tracking-tight text-paper">
                {title}
              </h1>
              <CardDescription className="text-sm leading-relaxed text-fog">
                {description}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pb-7 sm:px-8">{children}</CardContent>
      </Card>
      {showPrivacyLink && (
        <footer className="text-center text-xs text-fog">
          <Link
            href="/privacidad"
            className="cursor-pointer rounded-sm text-fog transition-colors hover:text-mist focus-visible:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Política de privacidad
          </Link>
        </footer>
      )}
    </main>
  )
}

export function AuthNotice({ children }: { children: React.ReactNode }) {
  return (
    <Alert
      variant="destructive"
      className="border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-destructive"
    >
      <AlertCircle className="size-4" />
      <AlertDescription className="text-destructive">{children}</AlertDescription>
    </Alert>
  )
}
