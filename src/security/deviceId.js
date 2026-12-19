"use strict";

const crypto = require("crypto");
const { BRICK_WALL_HASH_SECRET } = require("../config");

function hashDeviceId(deviceId) {
  return crypto
    .createHmac("sha256", BRICK_WALL_HASH_SECRET)
    .update(String(deviceId))
    .digest("hex");
}

function normalizeIpAddress(ip) {
  let value = String(ip || "").trim();
  if (value.indexOf("::ffff:") === 0) value = value.slice(7);
  return value || "unknown";
}

function hashIpAddress(ip) {
  return crypto
    .createHmac("sha256", BRICK_WALL_HASH_SECRET)
    .update("ip:" + normalizeIpAddress(ip))
    .digest("hex");
}

module.exports = {
  hashDeviceId,
  hashIpAddress
};
