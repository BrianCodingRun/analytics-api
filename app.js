// IMPORTS
const cors = require("cors");
const express = require("express");
const { analytics } = require("./routes/analytics.routes.js");
const { allowedOrigins } = require("./config/settings.js");

const app = express();

app.disable("x-powered-by");

// Seul Nginx, sur la même machine, est cru quand il annonce l'IP du visiteur
app.set("trust proxy", "loopback");

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    optionsSuccessStatus: 200,
  }),
);

// Le site public envoie du JSON en text/plain pour éviter un préflight CORS
app.use(
  express.json({ type: ["application/json", "text/plain"], limit: "2kb" }),
);

// Routes
app.use("/analytics", analytics);

// Corps illisible, trop gros, etc. : aucun détail interne n'est renvoyé
app.use((error, req, res, next) => {
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({
    message: status === 500 ? "Internal Server Error" : "Bad Request",
  });
});

module.exports = { app };
