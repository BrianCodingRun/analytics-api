const { Router } = require("express");
const {
  addAnalytics,
  getAllAnalytics,
} = require("../controllers/analytics.js");
const {
  limitVisits,
  requireAllowedOrigin,
  requireReadToken,
} = require("../middlewares/security.js");

const router = Router();

router.get("/", requireReadToken, getAllAnalytics);
router.post("/add", limitVisits, requireAllowedOrigin, addAnalytics);

module.exports = { analytics: router };
