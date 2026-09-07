/**
 * API guard: returns 401 Response when unauthenticated. Uses only DB-backed
 * session validation (no stateless JWT — revocation must be immediate).
 */
import { getSessionUser, type SessionUser } from "./session";

export async function requireUser(): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) {
    return new Response(JSON.stringify({ error: "Authentication required." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return user;
}

export function isResponse(v: unknown): v is Response {
  return v instanceof Response;
}
