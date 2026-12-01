# HTTPS Setup & WebAuthn Security

## Current Status

✅ **HTTPS is now ENABLED** on the local network!

### What was done:

1. **Generated Self-Signed Certificates** (valid for 1 year)
   - Location: `./certs/server.key` and `./certs/server.crt`
   - Generated using node-forge library (no OpenSSL needed)
   - Works on Windows, macOS, and Linux

2. **Updated Server to Use HTTPS**
   - Express server now loads certificates on startup
   - Listens on port 5000 with HTTPS protocol
   - Console message: "🔒 HTTPS server enabled"

3. **Fixed CORS for HTTPS**
   - Accepts both HTTP and HTTPS origins
   - Regex pattern: `/^https?:\/\/(192\.168\.|10\.|172\.)/`

## How to Access

### From Mobile Device (iOS/Android):
```
https://10.209.204.126:5000/host
```

**Note:** You'll see a certificate warning. This is normal for self-signed certificates on local networks.
- **iOS**: Tap "Advanced" → "Visit Website"
- **Android**: Tap "Advanced" → "Proceed to 10.209.204.126"

### From Desktop Browser:
```
https://127.0.0.1:5000/host
https://192.168.x.x:5000/host (your actual LAN IP)
```

## WebAuthn Prerequisite

⚠️ **WebAuthn REQUIRES HTTPS**

Now that HTTPS is enabled, WebAuthn-based biometric authentication is possible:
- Registration and authentication challenges require secure context
- Credentials are stored on-device (platform authenticator)
- Cross-device biometric verification supported

## Certificate Details

- **Type**: Self-signed X.509 certificate
- **Key Algorithm**: RSA 2048-bit
- **Validity**: 365 days from generation
- **Domains**: localhost, 127.0.0.1, ::1, and all private network ranges (10.x, 192.168.x, 172.16-31.x)

## Regenerating Certificates

If certificates expire or you need to regenerate:

```bash
node generate-cert.js
npm run dev  # Restart server to load new certificates
```

## Next Steps: Proper WebAuthn Implementation

To implement full WebAuthn support per the specification:

1. **Registration Flow** (already setup in code):
   - Client requests registration options from `/api/webauthn/register/options`
   - Server generates challenge and returns options
   - Client creates credential with biometric (Face ID/Touch ID)
   - Client sends attestation to `/api/webauthn/register/verify`
   - Server verifies and stores credential

2. **Authentication Flow**:
   - Client requests authentication options from `/api/webauthn/authenticate/options`
   - Server generates challenge
   - Client performs biometric and sends assertion
   - Server verifies assertion against stored credential
   - User authenticated

3. **Libraries Already Installed**:
   - `@simplewebauthn/server` - For challenge generation and verification
   - `@simplewebauthn/browser` - For client-side credential creation

4. **Recommended Next Phase**:
   - Update `/api/biometric/enroll-fingerprint` to use `generateRegistrationOptions()`
   - Update `/api/biometric/verify-fingerprint` to use `generateAuthenticationOptions()`
   - Add proper server-side credential storage with user ID mapping
   - Test with mobile Safari (iOS 16+) and Chrome (Android)

## Security Notes

- Certificates are **NOT** trusted by browser default (self-signed)
- This is **ONLY suitable for local network development**
- For production: Use CA-signed certificates (Let's Encrypt, etc.)
- For public URLs: Must use proper HTTPS certificates
- Each certificate is unique and generated on first run

## Troubleshooting

**"Certificate not trusted" warning:**
- ✅ This is expected for self-signed certificates
- ✅ Safe to proceed on local network

**"HTTPS server not starting":**
- Check: `./certs/server.key` and `./certs/server.crt` exist
- Run: `node generate-cert.js` to regenerate
- Restart: `npm run dev`

**Port 5000 already in use:**
- Kill the process: `taskkill /PID <process-id> /F`
- Or change port in `server/index.ts`

**Mobile device can't connect:**
- Ensure device is on same WiFi network
- Check firewall settings allow port 5000
- Try accessing via IP address instead of hostname
- Check CORS headers are being sent

