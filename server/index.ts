import express, { type Request, Response, NextFunction } from "express";
import cors from "cors";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import https from "https";
import { createSecureContext } from "tls";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { networkInterfaces } from "os";
import { WebSocketServer, type WebSocket } from "ws";

// Function to detect the local network IP address
function getLocalIpAddress(): string {
  const interfaces = networkInterfaces();
  
  // Prefer non-loopback IPv4 addresses, prioritizing common local networks
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (!iface) continue;
    
    for (const addr of iface) {
      // Skip loopback and IPv6 for now
      if (addr.family === "IPv4" && !addr.address.startsWith("127.")) {
        // Prioritize private network addresses
        if (addr.address.startsWith("192.168.") || 
            addr.address.startsWith("10.") || 
            addr.address.startsWith("172.")) {
          return addr.address;
        }
      }
    }
  }
  
  // Fallback to localhost if no network interface found
  return "127.0.0.1";
}

const app = express();
const replitPreviewOrigin =
  process.env.NODE_ENV !== "production" && process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : undefined;

app.use(cors({
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow the exact Replit dev origin so Vite modules load, without widening production CORS.
    if (!origin ||
      origin === replitPreviewOrigin ||
      origin.startsWith("http://localhost") ||
      origin.startsWith("https://localhost") ||
      origin.startsWith("http://127.0.0.1") ||
      origin.startsWith("https://127.0.0.1") ||
      /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)\d+\.\d+/.test(origin)
    ) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
}));

// Try to load HTTPS certificates for secure local network
let httpServer: any;
const certDir = join(process.cwd(), "certs");
const keyPath = join(certDir, "server.key");
const certPath = join(certDir, "server.crt");

        import { initDb } from "./sqlite";

// Use HTTPS only in production, not in development (avoids proxy SSL issues)
if (process.env.NODE_ENV === "production" && existsSync(keyPath) && existsSync(certPath)) {
  try {
    const key = readFileSync(keyPath, "utf-8");
    const cert = readFileSync(certPath, "utf-8");
    httpServer = https.createServer({ key, cert }, app);
    console.log("🔒 HTTPS server enabled");
  } catch (err) {
    console.warn("⚠️ Failed to load HTTPS certs, falling back to HTTP:", err);
    httpServer = createServer(app);
  }
} else {
  httpServer = createServer(app);
  if (process.env.NODE_ENV === "production") {
    console.log("ℹ️  HTTP mode - for HTTPS, run: node generate-cert.js");
  }
}

// Create WebSocket server for real-time broadcasting
        initDb();
export const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    limit: "50mb", // Increase limit for base64-encoded images
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: "50mb" }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

// Get server info (IP address and port) for generating correct share links
app.get("/api/server-info", (req, res) => {
  const port = parseInt(process.env.PORT || "5000", 10);
  const serverIp = getLocalIpAddress();
  // Determine if using HTTPS (certificates exist)
  const certDir = join(process.cwd(), "certs");
  const keyPath = join(certDir, "server.key");
  const certPath = join(certDir, "server.crt");
  const isHttps = existsSync(keyPath) && existsSync(certPath);
  const protocol = isHttps ? "https" : "http";
  res.json({ serverIp, serverPort: port, protocol });
});

(async () => {
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
