// IMPORTS
const dotenv = require("dotenv");

// Init dotenv.config for environment variable
dotenv.config({ quiet: true });

const required = (name, minLength = 1) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`❌ ${name} is not defined in .env`);
  if (value.length < minLength) {
    throw new Error(`❌ ${name} must be at least ${minLength} characters long`);
  }
  return value;
};

module.exports = {
  allowedOrigins: required("ORIGIN_CORS_AUTHORIZE")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  readToken: required("ANALYTICS_READ_TOKEN", 32),
  hashSecret: required("ANALYTICS_HASH_SECRET", 32),
  // Transition : lecture encore possible sans clé, mais jamais avec les IP
  publicRead: process.env.ANALYTICS_PUBLIC_READ === "true",
};
