// Lance la vraie API contre une base MongoDB locale et jetable.
// TEST_MONGODB_URI doit viser cette machine : la base de test est vidée.
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const path = require("node:path");
const { after, before, test } = require("node:test");
const mongoose = require("mongoose");

const base = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017";
assert.match(base, /^mongodb:\/\/127\.0\.0\.1:\d+$/, "base locale seulement");
const uri = `${base}/analytics-api-test`;

const root = path.join(__dirname, "..");
const token = "t".repeat(64);
const site = "https://nexmyr.com";
const visitorIp = "90.0.0.1";
const firefox =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const baseEnv = {
  ...process.env,
  MONGODB_URI: uri,
  ORIGIN_CORS_AUTHORIZE: `http://localhost:3000, ${site}`,
  ANALYTICS_READ_TOKEN: token,
  ANALYTICS_HASH_SECRET: "s".repeat(64),
  ANALYTICS_PUBLIC_READ: "",
};
const children = [];

const start = (port, env = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["server.js"], {
      cwd: root,
      env: { ...baseEnv, PORT: String(port), ...env },
    });
    children.push(child);
    child.stdout.on("data", (data) => {
      if (String(data).includes("running")) {
        resolve(`http://127.0.0.1:${port}/analytics`);
      }
    });
    child.stderr.on("data", (data) => reject(new Error(String(data))));
  });

const send = (url, body, headers = {}) =>
  fetch(`${url}/add`, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
      Origin: site,
      "User-Agent": firefox,
      "X-Forwarded-For": visitorIp,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const read = (url, query = "", auth = `Bearer ${token}`) =>
  fetch(`${url}${query}`, { headers: auth ? { Authorization: auth } : {} });

const visits = () => mongoose.connection.collection("analytics");
let closed;
let transition;

before(async () => {
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await visits().insertMany([
    oldVisit("2026-08-27T09:55:45.259Z"),
    oldVisit("2025-04-27T10:12:54.066Z"),
  ]);
  [closed, transition] = await Promise.all([
    start(5611),
    start(5612, { ANALYTICS_PUBLIC_READ: "true" }),
  ]);
});

after(async () => {
  children.forEach((child) => child.kill());
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const oldVisit = (timestamp) => ({
  timestamp: new Date(timestamp),
  pathname: "/contact",
  duration: 0,
  ip: "198.51.100.7",
  location: { country: "France", city: "Lyon" },
  device: "desktop",
  browser: "Chrome",
  os: "Windows",
});

test("la lecture est refusée sans la bonne clé", async () => {
  for (const auth of ["", "Bearer faux", `Basic ${token}`, "Bearer "]) {
    const res = await read(closed, "", auth);
    assert.equal(res.status, 401);
    assert.doesNotMatch(await res.text(), /contact/);
  }
});

test("la lecture avec la clé ne donne ni IP ni ville", async () => {
  const text = await (await read(closed)).text();
  assert.doesNotMatch(text, /198\.51|Lyon|"ip"/);
  assert.match(JSON.parse(text)[0].visitorId, /^[0-9a-f]{32}$/);
});

test("la période est filtrée, une date invalide est refusée", async () => {
  const res = await read(closed, "?from=2026-01-01&to=2026-09-01");
  assert.equal((await res.json()).length, 1);
  assert.equal((await read(closed, "?from=nimporte")).status, 400);
  assert.equal((await read(closed, "?from[$gt]=1")).status, 200);
});

test("pendant la transition, la lecture sans clé cache les IP", async () => {
  const res = await read(transition, "", "");
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.doesNotMatch(text, /198\.51|Lyon/);
  const [visit] = JSON.parse(text);
  assert.equal(visit.ip, visit.visitorId);
});

test("la visite envoyée par le site public est enregistrée sans IP", async () => {
  const res = await send(closed, { pathname: "/services?x=1", duration: 12.4 });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), site);

  const visit = await visits().findOne({ pathname: "/services" });
  assert.equal(visit.duration, 12);
  assert.equal(visit.location.country, "France");
  assert.equal(visit.browser, "Firefox");
  assert.equal(visit.os, "Windows");
  assert.equal(visit.device, "desktop");
  assert.ok(!JSON.stringify(visit).includes(visitorIp));
  assert.ok(Date.now() - visit.timestamp < 10_000);
});

test("les visites invalides ou d'une autre origine sont refusées", async () => {
  const good = { pathname: "/refuse", duration: 1 };
  const other = { Origin: "https://exemple.com" };
  assert.equal((await send(closed, good, other)).status, 403);
  assert.equal((await send(closed, "{")).status, 400);
  assert.equal((await send(closed, { pathname: "x", duration: 1 })).status, 400);
  assert.equal(
    (await send(closed, { pathname: { $gt: "" }, duration: 1 })).status,
    400,
  );
  assert.equal((await send(closed, { ...good, duration: -1 })).status, 400);
  assert.equal((await send(closed, { x: "a".repeat(5000) })).status, 413);
  assert.equal(await visits().countDocuments({ pathname: "/refuse" }), 0);
});

test("personne ne peut supprimer une visite", async () => {
  const { _id } = await visits().findOne({});
  for (const url of [closed, transition]) {
    const res = await fetch(`${url}/${_id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 404);
  }
  assert.ok(await visits().findOne({ _id }));
});

test("un visiteur ne peut pas envoyer des visites en masse", async () => {
  const from = { "X-Forwarded-For": "90.0.0.2" };
  const results = await Promise.all(
    Array.from({ length: 70 }, () =>
      send(transition, { pathname: "/masse", duration: 1 }, from),
    ),
  );
  const count = (status) => results.filter((r) => r.status === status).length;
  assert.equal(count(204), 60);
  assert.equal(count(429), 10);
  // Un autre visiteur n'est pas bloqué
  assert.equal(
    (await send(transition, { pathname: "/", duration: 1 })).status,
    204,
  );
});

test("l'API refuse de démarrer sans clé, ou avec une clé trop courte", () => {
  for (const value of ["", "court"]) {
    const { status, stderr } = spawnSync(process.execPath, ["server.js"], {
      cwd: root,
      env: { ...baseEnv, PORT: "5613", ANALYTICS_READ_TOKEN: value },
      timeout: 10_000,
    });
    assert.equal(status, 1);
    assert.match(String(stderr), /ANALYTICS_READ_TOKEN/);
  }
});

test("le nettoyage compte d'abord, puis efface les IP", async () => {
  const run = (...args) =>
    spawnSync(
      process.execPath,
      ["scripts/nettoyer-anciennes-visites.js", ...args],
      { cwd: root, env: baseEnv, encoding: "utf8", timeout: 20_000 },
    );
  const before = await (await read(closed)).json();

  const dry = run();
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /IP ou une ville à effacer : 2/);
  assert.match(dry.stdout, /plus de 13 mois à supprimer : 1/);
  assert.equal(await visits().countDocuments({ ip: { $exists: true } }), 2);

  const real = run("--appliquer");
  assert.equal(real.status, 0, real.stderr);
  assert.equal(await visits().countDocuments({ ip: { $exists: true } }), 0);
  const ttl = (await visits().indexes()).find((i) => i.expireAfterSeconds);
  assert.equal(ttl.expireAfterSeconds, 396 * 24 * 60 * 60);

  // Le nombre de visiteurs reste le même après le nettoyage
  const recent = (list) =>
    list.filter((v) => v.timestamp > "2026-01").map((v) => v.visitorId);
  const later = await (await read(closed)).json();
  assert.deepEqual(recent(later), recent(before));
});
