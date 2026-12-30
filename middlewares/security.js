const { createHash, timingSafeEqual } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const {
  allowedOrigins,
  publicRead,
  readToken,
} = require("../config/settings.js");

const digest = (value) => createHash("sha256").update(value).digest();
const expected = digest(readToken);

/** Lecture : il faut l'en-tête « Authorization: Bearer <clé> ». */
const requireReadToken = (req, res, next) => {
  if (publicRead) return next();

  const [, token] = /^Bearer (.+)$/.exec(req.get("authorization") ?? "") ?? [];
  // Comparaison à durée constante : le temps de réponse ne révèle rien
  if (token && timingSafeEqual(digest(token), expected)) return next();

  res.status(401).json({ message: "Unauthorized" });
};

/**
 * Enregistrement : appelé par le navigateur des visiteurs, donc sans clé
 * (elle y serait visible). L'origine et la limite freinent les abus.
 */
const requireAllowedOrigin = (req, res, next) => {
  if (allowedOrigins.includes(req.get("origin"))) return next();
  res.status(403).json({ message: "Forbidden" });
};

const limitVisits = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too Many Requests" },
});

module.exports = { limitVisits, requireAllowedOrigin, requireReadToken };
