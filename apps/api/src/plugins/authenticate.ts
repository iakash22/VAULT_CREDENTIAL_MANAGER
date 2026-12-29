import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { verifyAccessToken, type AccessTokenClaims } from "../auth/jwt.js";
import { findActiveSession } from "../auth/sessions.js";
import { requireDb } from "../httpError.js";

export async function authenticatePlugin(app: FastifyInstance): Promise<void> {
  app.decorateRequest("user", null);

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    let claims: AccessTokenClaims;
    try {
      claims = await verifyAccessToken(header.slice("Bearer ".length), app.config.JWT_SECRET);
    } catch {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    // Outside the try: a database failure must be a 5xx, not a sign-out.
    const session = await findActiveSession(requireDb(app.db), claims.sessionId, claims.id);
    if (!session) {
      return reply.status(401).send({ error: "Unauthorized" });
    }
    request.user = claims;
  });
}
