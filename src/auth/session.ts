import { SignJWT, jwtVerify } from "jose";
import type { RequestHandler } from "express";
import { ObjectId, type WithId } from "mongodb";
import { accounts, type Account, type Role } from "./accounts.js";

const audience = "caresync-api";
const issuer = "caresync";
export function key() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw Error("Missing signing configuration");
  return new TextEncoder().encode(secret);
}

export function profile(user: WithId<Account>) {
  const { name, email, avatar, role } = user;
  return { id: user._id.toHexString(), name, email, avatar, role };
}

export function issue(user: WithId<Account>) {
  return new SignJWT({ version: user.version })
    .setProtectedHeader({ alg: "HS256" }).setSubject(user._id.toHexString())
    .setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime("7d").sign(key());
}

export function requireUser(...roles: Role[]): RequestHandler {
  return async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    const verified = token && await jwtVerify(token, key(), {
      issuer, audience, algorithms: ["HS256"], requiredClaims: ["exp", "sub"],
    }).catch(() => null);
    if (!verified || !ObjectId.isValid(verified.payload.sub!)) {
      res.status(401).json({ error: "Please sign in." });
      return;
    }
    const user = await (await accounts()).findOne({ _id: new ObjectId(verified.payload.sub) });
    if (!user || user.version !== verified.payload.version) {
      res.status(401).json({ error: "Session expired." });
      return;
    }
    if (user.suspended || (roles.length && !roles.includes(user.role))) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    res.locals.user = profile(user);
    res.locals.version = user.version;
    next();
  };
}
