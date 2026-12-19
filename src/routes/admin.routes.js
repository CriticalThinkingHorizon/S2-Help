"use strict";

const express = require("express");
const { requireSameOrigin } = require("../security/origin");
const { createRateLimiter } = require("../security/rateLimit");
const {
  isAdminConfigured,
  verifyAdminPassword,
  createAdminSession,
  getAdminSession,
  setAdminCookie,
  clearAdminCookie,
  requireAdmin
} = require("../security/adminSession");
const {
  adminLoginSchema,
  adminToggleSchema,
  adminBulkSchema,
  adminIdSchema,
  adminSlugSchema
} = require("../polls/validation");
const {
  PollUnavailableError,
  PollNotFoundError,
  listSubmissions,
  setSubmissionsConfirmed
} = require("../services/poll.service");
const { broadcastPollStats } = require("../sockets/poll.socket");

const DEFAULT_SLUG = "brick-wall";
const ENTRYPOINT_RE = /^[a-z0-9_-]{1,64}$/;

const loginLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 10 });
const adminLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 300 });

const router = express.Router();
const ipKey = function (req) { return req.ip || req.socket.remoteAddress || "unknown"; };

function resolveSlug(value) {
  if (value === undefined || value === null || value === "") return DEFAULT_SLUG;
  const parsed = adminSlugSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function handleServiceError(error, res) {
  if (error instanceof PollNotFoundError) {
    res.status(404).json({ error: "Poll not found" });
    return;
  }
  if (error instanceof PollUnavailableError) {
    res.status(503).json({ error: "Poll analytics are temporarily unavailable" });
    return;
  }
  console.error("[Admin] Request failed:", error.message || error);
  res.status(500).json({ error: "Admin request failed" });
}

async function refreshPublicStats(slug) {
  try {
    await broadcastPollStats(slug);
  } catch (error) {
    console.error("[Admin] Failed to broadcast poll stats:", error.message || error);
  }
}

router.post(
  "/admin/login",
  requireSameOrigin,
  loginLimiter.middleware(ipKey),
  function (req, res) {
    if (!isAdminConfigured()) {
      res.status(503).json({ error: "Admin access is not configured" });
      return;
    }
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    if (!verifyAdminPassword(parsed.data.password)) {
      res.status(401).json({ error: "Invalid password" });
      return;
    }
    const session = createAdminSession();
    setAdminCookie(req, res, session.token);
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, expiresAt: session.expiresAt });
  }
);

router.post("/admin/logout", requireSameOrigin, function (req, res) {
  clearAdminCookie(req, res);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true });
});

router.get("/admin/session", requireSameOrigin, function (req, res) {
  const session = getAdminSession(req);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    authenticated: Boolean(session),
    configured: isAdminConfigured(),
    expiresAt: session ? session.expiresAt : null
  });
});

router.get(
  "/admin/submissions",
  requireSameOrigin,
  adminLimiter.middleware(ipKey),
  requireAdmin,
  async function (req, res) {
    const slug = resolveSlug(req.query.slug);
    if (!slug) {
      res.status(400).json({ error: "Invalid poll" });
      return;
    }
    let entrypoint = null;
    if (req.query.entrypoint !== undefined && req.query.entrypoint !== "") {
      if (typeof req.query.entrypoint !== "string" ||
          !ENTRYPOINT_RE.test(req.query.entrypoint)) {
        res.status(400).json({ error: "Invalid entrypoint" });
        return;
      }
      entrypoint = req.query.entrypoint;
    }

    const answerFilters = {};
    for (const key of ["bricked", "success"]) {
      const raw = req.query[key];
      if (raw === undefined || raw === "") continue;
      if (typeof raw !== "string" || !ENTRYPOINT_RE.test(raw)) {
        res.status(400).json({ error: "Invalid answer filter" });
        return;
      }
      answerFilters[key] = raw;
    }

    try {
      const result = await listSubmissions(slug, {
        entrypoint: entrypoint,
        answers: answerFilters
      });
      res.setHeader("Cache-Control", "no-store");
      res.json({
        ok: true,
        slug: slug,
        entrypoint: entrypoint,
        answers: answerFilters,
        submissions: result.submissions,
        counts: result.counts
      });
    } catch (error) {
      handleServiceError(error, res);
    }
  }
);

router.patch(
  "/admin/submissions/:id",
  requireSameOrigin,
  adminLimiter.middleware(ipKey),
  requireAdmin,
  async function (req, res) {
    const slug = resolveSlug(req.query.slug);
    if (!slug) {
      res.status(400).json({ error: "Invalid poll" });
      return;
    }
    const id = adminIdSchema.safeParse(req.params.id);
    if (!id.success) {
      res.status(400).json({ error: "Invalid submission" });
      return;
    }
    const body = adminToggleSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    try {
      const updated = await setSubmissionsConfirmed(slug, [id.data], body.data.confirmed);
      await refreshPublicStats(slug);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        ok: true,
        id: id.data,
        confirmed: body.data.confirmed,
        updated: updated
      });
    } catch (error) {
      handleServiceError(error, res);
    }
  }
);

router.post(
  "/admin/submissions/confirm",
  requireSameOrigin,
  adminLimiter.middleware(ipKey),
  requireAdmin,
  async function (req, res) {
    const slug = resolveSlug(req.query.slug);
    if (!slug) {
      res.status(400).json({ error: "Invalid poll" });
      return;
    }
    const body = adminBulkSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    try {
      const updated = await setSubmissionsConfirmed(slug, body.data.ids, body.data.confirmed);
      await refreshPublicStats(slug);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        ok: true,
        ids: body.data.ids,
        confirmed: body.data.confirmed,
        updated: updated
      });
    } catch (error) {
      handleServiceError(error, res);
    }
  }
);

module.exports = router;
