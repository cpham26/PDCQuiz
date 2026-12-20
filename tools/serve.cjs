"use strict";

const http = require("node:http");
const path = require("node:path");
const { site } = require("./site.cjs");

const types = {
  ".json": "application/json", ".html": "text/html", ".js": "text/javascript",
  ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css", ".md": "text/markdown", ".txt": "text/plain"
};

// Serve only the runtime map, never the repository, .git or local test files.
async function serve(files, port = 0) {
  const server = http.createServer((req, res) => {
    let name;
    try {
      name = decodeURIComponent(req.url.split("?")[0].slice(1)) || "index.html";
    } catch {
      res.writeHead(400);
      return res.end();
    }
    if (!["HEAD", "GET"].includes(req.method) || !files.has(name)) {
      res.writeHead(404);
      return res.end();
    }
    const mime = types[path.extname(name)];
    res.setHeader("Content-Type", mime === "image/png" ? mime : mime + "; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(files.get(name));
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    url: "http://127.0.0.1:" + server.address().port + "/",
    close() {
      return new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
      });
    }
  };
}

if (require.main === module) {
  serve(site(false), Number(process.env.PORT || 3000)).then(({ url }) => {
    console.log("PDC Quiz · " + url.replace("127.0.0.1", "localhost") + " (Ctrl+C to stop)");
  });
}

module.exports = { serve };
