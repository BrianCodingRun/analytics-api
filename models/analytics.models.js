const { Schema, model, models } = require("mongoose");

const AnalyticsSchema = new Schema({
  timestamp: { type: Date, required: true },
  pathname: { type: String, required: true },
  duration: { type: Number, required: true },
  visitorId: { type: String, required: true },
  // Présent seulement sur les visites d'avant la version 2 : jamais écrit
  ip: { type: String },
  location: {
    country: { type: String, required: true },
  },
  device: { type: String, required: true },
  browser: { type: String, required: true },
  os: { type: String, required: true },
});

const Analytics = models.Analytics || model("Analytics", AnalyticsSchema);
module.exports = { Analytics };
