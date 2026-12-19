"use strict";

const express = require("express");
const healthRoutes = require("./health.routes");
const pollRoutes = require("./poll.routes");
const adminRoutes = require("./admin.routes");

const router = express.Router();

router.use("/", healthRoutes);
router.use("/", pollRoutes);
router.use("/", adminRoutes);

module.exports = router;
