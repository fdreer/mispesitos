import { toNextJsHandler } from "better-auth/next-js"

import { auth } from "@/auth"
import { releaseInvitationClaim } from "@/server/access"
import { runWithInviteClaimContext } from "@/server/invite-claim-context"

const handlers = toNextJsHandler(auth)

export async function GET(request: Request): Promise<Response> {
  return runWithInviteClaimContext(
    () => handlers.GET(request),
    async ({ invitationId, claimedAt }) => {
      await releaseInvitationClaim(invitationId, claimedAt)
    },
  )
}

export async function POST(request: Request): Promise<Response> {
  return runWithInviteClaimContext(
    () => handlers.POST(request),
    async ({ invitationId, claimedAt }) => {
      await releaseInvitationClaim(invitationId, claimedAt)
    },
  )
}
