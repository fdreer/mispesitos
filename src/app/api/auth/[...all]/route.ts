import { toNextJsHandler } from "better-auth/next-js"

import { auth } from "@/auth"
import { releaseInvitationClaim } from "@/server/access"
import { runWithInviteClaimContext } from "@/server/invite-claim-context"

const handlers = toNextJsHandler(auth)

export const GET = handlers.GET

export async function POST(request: Request): Promise<Response> {
  return runWithInviteClaimContext(
    () => handlers.POST(request),
    async ({ token, claimedAt }) => {
      await releaseInvitationClaim(token, claimedAt)
    },
  )
}
