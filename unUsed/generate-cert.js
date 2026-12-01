/**
 * Generate self-signed certificate for HTTPS on local network
 * Run: node generate-cert.js
 * Uses Node.js crypto module for certificate generation (no OpenSSL needed)
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import { generateKeyPairSync } from "crypto";
import { X509Certificate } from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.join(__dirname, "certs");

// Create certs directory if it doesn't exist
if (!fs.existsSync(certDir)) {
  fs.mkdirSync(certDir, { recursive: true });
  console.log("📁 Created certs directory");
}

const keyPath = path.join(certDir, "server.key");
const certPath = path.join(certDir, "server.crt");

// Check if certificates already exist
if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
  console.log("✅ Certificates already exist in", certDir);
  process.exit(0);
}

try {
  console.log("🔐 Generating self-signed certificate...");

  // Try using node-forge if installed (most reliable)
  try {
    console.log("📝 Using node-forge for certificate generation...");
    const forge = await import("node-forge");
    const pki = forge.default.pki;
    const rsa = forge.default.rsa;

    // Generate RSA key pair
    const keys = rsa.generateKeyPair(2048);

    // Create certificate
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = "01";
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(
      cert.validity.notAfter.getFullYear() + 1
    );

    cert.setSubject([
      { name: "commonName", value: "localhost" },
      { name: "organizationName", value: "AttendSync" },
      { name: "countryName", value: "US" },
    ]);
    cert.setIssuer(cert.subject.attributes);
    cert.setExtensions([
      {
        name: "basicConstraints",
        cA: false,
      },
      {
        name: "keyUsage",
        keyCertSign: false,
        digitalSignature: true,
        keyEncipherment: true,
      },
      {
        name: "subjectAltName",
        altNames: [
          { type: 2, value: "localhost" },
          { type: 2, value: "127.0.0.1" },
          { type: 2, value: "::1" },
        ],
      },
    ]);

    cert.sign(keys.privateKey, forge.default.md.sha256.create());

    // Convert to PEM
    const certPem = pki.certificateToPem(cert);
    const keyPem = pki.privateKeyToPem(keys.privateKey);

    fs.writeFileSync(keyPath, keyPem);
    fs.writeFileSync(certPath, certPem);
    console.log("✅ Certificate generated successfully!");
    console.log(`📝 Key: ${keyPath}`);
    console.log(`📝 Cert: ${certPath}`);
    process.exit(0);
  } catch (err) {
    console.log(
      "⚠️  node-forge not available, trying mkcert or openssl..."
    );

    // Fallback: try mkcert if installed
    try {
      execSync(
        `mkcert -key-file "${keyPath}" -cert-file "${certPath}" localhost 127.0.0.1`,
        {
          stdio: "pipe",
        }
      );
      console.log("✅ Certificate generated successfully using mkcert!");
      console.log(`📝 Key: ${keyPath}`);
      console.log(`📝 Cert: ${certPath}`);
      process.exit(0);
    } catch (err2) {
      throw err;
    }
  }
} catch (error) {
  console.log("\n❌ Could not generate certificate automatically");
  console.log(
    "\n📌 Please install one of these tools:\n" +
      "   Option 1 (Recommended): npm install node-forge\n" +
      "   Option 2: Download mkcert from https://github.com/FiloSottile/mkcert/releases\n" +
      "   Option 3: Use Chocolatey: choco install mkcert\n"
  );
  console.log("\nError:", error.message);
  process.exit(1);
}
