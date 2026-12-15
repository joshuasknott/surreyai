import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { normalizeEmail, timingSafeEqual, validEmail } from "./security";

const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
  { timeoutDuration: 5_000 },
);

export type GoogleIdentity = { subject: string; email: string; name: string };
export type GoogleVerifier = (
  credential: string,
  clientId: string,
  nonce: string,
) => Promise<GoogleIdentity>;

// The key resolver is injectable for signed-token tests. Production always uses
// Google's fixed JWKS endpoint, never a URL supplied by a token or request.
export function createGoogleVerifier(
  keys: JWTVerifyGetKey = googleKeys,
): GoogleVerifier {
  return async (credential, clientId, nonce) => {
    const { payload } = await jwtVerify(credential, keys, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
      requiredClaims: ["sub", "exp", "iat", "email", "nonce"],
      maxTokenAge: "10m",
      clockTolerance: 5,
    });
    if (
      !payload.sub ||
      payload.sub.length > 255 ||
      typeof payload.email !== "string" ||
      !validEmail(payload.email) ||
      payload.email_verified !== true ||
      typeof payload.nonce !== "string" ||
      !timingSafeEqual(payload.nonce, nonce) ||
      (payload.azp !== undefined && payload.azp !== clientId)
    )
      throw new Error("Invalid Google identity");
    const email = normalizeEmail(payload.email);
    return {
      subject: payload.sub,
      email,
      name:
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim().slice(0, 120)
          : email.split("@")[0].slice(0, 120),
    };
  };
}

export const verifyGoogleCredential = createGoogleVerifier();
