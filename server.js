/**
 * Startup file for cPanel "Setup Node.js App" (Phusion Passenger) and any host
 * that wants a plain `node server.js` entry point.
 *
 * Run `npm run build` first. Then point the host's "Application startup file" to
 * this file. The port comes from the PORT environment variable (Passenger sets it
 * for you; elsewhere it defaults to 3000).
 */
const { createServer } = require("node:http");
const next = require("next");

const port = parseInt(process.env.PORT || "3000", 10);
const hostname = process.env.HOSTNAME || "0.0.0.0";
process.env.NODE_ENV = "production";

const app = next({ dev: false, dir: __dirname, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    createServer((req, res) => handle(req, res)).listen(port, () => {
      console.log(`ClientOS ready on http://${hostname}:${port}`);
    });
  })
  .catch((err) => {
    console.error("ClientOS failed to start:", err);
    process.exit(1);
  });
