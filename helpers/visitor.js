const { createHmac } = require("node:crypto");
const geoip = require("geoip-country");
const { UAParser } = require("ua-parser-js");
const { hashSecret } = require("../config/settings.js");

/**
 * Identifiant qui change chaque jour : il compte les visiteurs sans permettre
 * de retrouver l'IP ni de suivre quelqu'un d'un jour à l'autre.
 */
const getVisitorId = (ip, date, userAgent = "") =>
  createHmac("sha256", hashSecret)
    .update(`${new Date(date).toISOString().slice(0, 10)}|${ip}|${userAgent}`)
    .digest("hex")
    .slice(0, 32);

/** Pays trouvé dans une base locale : l'IP ne part chez aucun service tiers. */
const getCountry = (ip) => geoip.lookup(ip)?.name ?? "Unknown";

const getDevice = (userAgent = "") => {
  const { browser, device, os } = UAParser(userAgent);
  return {
    device: ["mobile", "tablet"].includes(device.type)
      ? device.type
      : "desktop",
    browser: browser.name || "Unknown",
    os: os.name || "Unknown",
  };
};

module.exports = { getCountry, getDevice, getVisitorId };
