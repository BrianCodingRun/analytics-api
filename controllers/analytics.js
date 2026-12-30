const { Analytics } = require("../models/analytics.models.js");
const { connectToDatabase } = require("../config/database.js");
const {
  getCountry,
  getDevice,
  getVisitorId,
} = require("../helpers/visitor.js");
const { publicRead } = require("../config/settings.js");

const MAX_DURATION = 3600;

/** Ne laisse jamais sortir une IP, même celles des anciennes visites. */
const toPublicVisit = (visit) => {
  const visitorId = visit.visitorId ?? getVisitorId(visit.ip, visit.timestamp);
  return {
    _id: visit._id,
    timestamp: visit.timestamp,
    pathname: visit.pathname,
    duration: visit.duration,
    visitorId,
    // Le tableau de bord 0.5.0 compte les visiteurs avec le champ « ip »
    ...(publicRead && { ip: visitorId }),
    location: { country: visit.location?.country ?? "Unknown" },
    device: visit.device,
    browser: visit.browser,
    os: visit.os,
  };
};

const parseDate = (value) => {
  if (value === undefined) return undefined;
  const date = new Date(typeof value === "string" ? value : NaN);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getAllAnalytics = async (req, res) => {
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  if (from === null || to === null) {
    return res.status(400).json({ message: "Invalid date" });
  }

  const timestamp = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const filter = from || to ? { timestamp } : {};

  await connectToDatabase();
  const visits = await Analytics.find(filter).sort({ timestamp: 1 }).lean();
  res.set("Cache-Control", "no-store").json(visits.map(toPublicVisit));
};

const addAnalytics = async (req, res) => {
  const { pathname, duration } = req.body ?? {};

  if (
    typeof pathname !== "string" ||
    !pathname.startsWith("/") ||
    pathname.length > 300 ||
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration < 0
  ) {
    return res.status(400).json({ message: "Invalid visit" });
  }

  const timestamp = new Date();
  const userAgent = req.get("user-agent") ?? "";

  await connectToDatabase();
  await Analytics.create({
    timestamp,
    pathname: pathname.split(/[?#]/)[0],
    duration: Math.min(Math.round(duration), MAX_DURATION),
    visitorId: getVisitorId(req.ip, timestamp, userAgent),
    location: { country: getCountry(req.ip) },
    ...getDevice(userAgent),
  });
  res.status(204).end();
};

module.exports = { addAnalytics, getAllAnalytics };
