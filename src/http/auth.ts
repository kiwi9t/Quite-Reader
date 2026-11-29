import type * as http from "node:http";
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from "jose";

import { getEnv } from "../config/env";
import { ApiError } from "./apiError";
import { logEvent } from "./logger";

/**
 * Supabase Auth access-token verification.
 *
 * The frontend signs in with Supabase Auth and sends the session's access
 * token as `Authorization: Bearer <token>`. The backend verifies it locally:
 * - with the project's JWKS (asymmetric signing keys, Supabase's default), or
 * - with SUPABASE_JWT_SECRET when the project still uses the legacy HS256 secret.
 *
 * 前端用 Supabase Auth 登录，把 access token 放在 Authorization 头里。
 * 后端在本地验证：默认用项目的 JWKS；老项目可配置 SUPABASE_JWT_SECRET（HS256）。
 */
export interface AuthUser {
  userId: string;
  email?: string;
}

let jwks: JWTVerifyGetKey | null = null;

export function isAuthConfigured(): boolean {
  return Boolean(getSupabaseUrl());
}

function getSupabaseUrl(): string | undefined {
  return getEnv("SUPABASE_URL")?.replace(/\/+$/, "");
}

/**
 * Returns the signed-in user, or null when the request carries no token.
 * A token that is present but invalid or expired is rejected with 401, so the
 * frontend knows to refresh or sign in again.
 */
export async function getAuthUser(
  req: http.IncomingMessage
): Promise<AuthUser | null> {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    throw new ApiError(401, "UNAUTHORIZED", "Malformed Authorization header.");
  }

  const supabaseUrl = getSupabaseUrl();
  if (!supabaseUrl) {
    throw new ApiError(
      503,
      "AUTH_NOT_CONFIGURED",
      "Sign-in is not configured on this server (SUPABASE_URL is missing)."
    );
  }

  let payload: JWTPayload;
  try {
    payload = await verifyToken(match[1], supabaseUrl);
  } catch (error) {
    // Log why (never the token) so a misconfiguration shows up in the logs.
    logEvent("warn", "auth_token_rejected", {
      reason: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    });
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Your sign-in has expired. Please sign in again."
    );
  }

  if (!payload.sub) {
    throw new ApiError(401, "UNAUTHORIZED", "Token has no subject.");
  }

  return {
    userId: payload.sub,
    email: typeof payload.email === "string" ? payload.email : undefined,
  };
}

export async function requireAuthUser(
  req: http.IncomingMessage
): Promise<AuthUser> {
  const user = await getAuthUser(req);
  if (!user) {
    throw new ApiError(401, "UNAUTHORIZED", "Please sign in first.");
  }
  return user;
}

async function verifyToken(token: string, supabaseUrl: string): Promise<JWTPayload> {
  const options = {
    issuer: `${supabaseUrl}/auth/v1`,
    audience: "authenticated",
  };

  // Pick the method from the token itself: legacy projects sign with HS256
  // (shared secret), current ones with ES256/RS256 (JWKS). A leftover
  // SUPABASE_JWT_SECRET therefore never breaks asymmetric tokens.
  const { alg } = decodeProtectedHeader(token);
  const secret = getEnv("SUPABASE_JWT_SECRET");
  if (alg === "HS256") {
    if (!secret) {
      throw new Error("HS256 token but SUPABASE_JWT_SECRET is not set");
    }
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { ...options, algorithms: ["HS256"] }
    );
    return payload;
  }

  jwks ??= createRemoteJWKSet(
    new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`)
  );
  const { payload } = await jwtVerify(token, jwks, {
    ...options,
    algorithms: ["ES256", "RS256", "EdDSA"],
  });
  return payload;
}
