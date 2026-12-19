"use strict";

const crypto = require("crypto");
const { ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = require("../config");

const ADMIN_COOKIE_NAME = "s2_admin_session";
const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function hmac(value) {
  return crypto
    .createHmac("sha256", ADMIN_SESSION_SECRET + ":admin")
    .update(value)
    .digest("base64url");
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isAdminConfigured() {
  return Boolean(ADMIN_PASSWORD);
}

function verifyAdminPassword(password) {
  if (!ADMIN_PASSWORD || typeof password !== "string") return false;
  const provided = crypto.createHash("sha256").update(password).digest();
  const expected = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(provided, expected);
}

function createAdminSession() {
  const sessionId = crypto.randomBytes(24).toString("base64url");
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  const payload = sessionId + "." + expiresAt;
  return {
    token: payload + "." + hmac(payload),
    expiresAt
  };
}

function verifyAdminToken(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const sessionId = parts[0];
  const expiresAt = Number(parts[1]);
  if (!sessionId || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  if (!safeEqual(parts[2], hmac(sessionId + "." + parts[1]))) return null;

  return {
    sessionId,
    expiresAt
  };
}

function parseCookies(header) {
  const cookies = {};
  if (typeof header !== "string" || !header) return cookies;
  header.split(";").forEach(function (part) {
    const index = part.indexOf("=");
    if (index < 0) return;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) return;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch (error) {
      cookies[key] = value;
    }
  });
  return cookies;
}

function getAdminSession(req) {
  const token = parseCookies(req.headers.cookie)[ADMIN_COOKIE_NAME] || null;
  return verifyAdminToken(token);
}

function setAdminCookie(req, res, token) {
  const secure = req.secure || req.headers["x-forwarded-proto"] === "https";
  const attributes = [
    ADMIN_COOKIE_NAME + "=" + encodeURIComponent(token),
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=" + Math.floor(ADMIN_SESSION_TTL_MS / 1000)
  ];
  if (secure) attributes.push("Secure");
  res.setHeader("Set-Cookie", attributes.join("; "));
}

function clearAdminCookie(req, res) {
  const secure = req.secure || req.headers["x-forwarded-proto"] === "https";
  const attributes = [
    ADMIN_COOKIE_NAME + "=",
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0"
  ];
  if (secure) attributes.push("Secure");
  res.setHeader("Set-Cookie", attributes.join("; "));
}

function requireAdmin(req, res, next) {
  const session = getAdminSession(req);
  if (!session) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.adminSession = session;
  next();
}

module.exports = {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_MS,
  isAdminConfigured,
  verifyAdminPassword,
  createAdminSession,
  verifyAdminToken,
  getAdminSession,
  setAdminCookie,
  clearAdminCookie,
  requireAdmin
};
