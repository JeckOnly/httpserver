const express = require("express");
const os = require("os");

const app = express();
const port = Number(process.env.PORT || 3000);
const serviceName = process.env.SERVICE_NAME || "backend-b";
const instanceName = process.env.INSTANCE_NAME || os.hostname();

app.disable("x-powered-by");
app.use(express.json());

function requestInfo(req, extra) {
  return {
    service: serviceName,
    instance: instanceName,
    hostname: os.hostname(),
    message: `Hello from ${serviceName} (${instanceName})`,
    method: req.method,
    path: req.path,
    originalUrl: req.originalUrl,
    forwarded: {
      host: req.get("x-forwarded-host") || null,
      proto: req.get("x-forwarded-proto") || null,
      prefix: req.get("x-forwarded-prefix") || null,
      for: req.get("x-forwarded-for") || null,
      realIp: req.get("x-real-ip") || null
    },
    time: new Date().toISOString(),
    ...extra
  };
}

app.get("/", (req, res) => {
  res.json(requestInfo(req, { route: "backend-b root" }));
});

app.get("/hello", (req, res) => {
  res.json(requestInfo(req, { route: "backend-b hello" }));
});

app.get("/dashboard", (req, res) => {
  res.json(requestInfo(req, { route: "backend-b dashboard", role: "admin" }));
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: serviceName,
    instance: instanceName,
    time: new Date().toISOString()
  });
});

app.get("/headers", (req, res) => {
  res.json(requestInfo(req, { headers: req.headers }));
});

app.use((req, res) => {
  res.status(404).json(requestInfo(req, { error: "Not Found" }));
});

app.listen(port, "0.0.0.0", () => {
  console.log(`${serviceName} (${instanceName}) listening on port ${port}`);
});
