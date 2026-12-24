import "server-only"

export type PrivacyPageConfig = {
  contactEmail: string
}

export function getPrivacyPageConfig(
  env: Record<string, string | undefined> = process.env
): PrivacyPageConfig | null {
  const googleClientId = env.GOOGLE_CLIENT_ID?.trim()
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET?.trim()
  const contactEmail = env.PRIVACY_CONTACT_EMAIL?.trim()

  if (!googleClientId || !googleClientSecret || !contactEmail) {
    return null
  }

  return { contactEmail }
}

export function isPrivacyPageEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getPrivacyPageConfig(env) !== null
}
