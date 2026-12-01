# WebAuthn Setup for Phone Testing

## Problem

WebAuthn requires:
1. ✅ HTTPS (we have this)
2. ✅ Trusted Certificate (we generated with mkcert)
3. ❌ **Certificate trusted on your phone** (THIS IS MISSING)

The error "WebAuthn is not supported on sites with TLS certificate errors" means your phone doesn't trust the certificate.

## Solution: Install mkcert CA on Android Phone

### Step 1: Export the CA Certificate
On your **PC**, find the mkcert CA file:
```powershell
# Find mkcert root CA location
$mkcertPath = & where mkcert
Write-Host "mkcert installed at: $mkcertPath"

# Find CA location (usually in ~/.local/share/mkcert on Windows)
$env:USERPROFILE + "\AppData\Local\mkcert\"
```

The root CA file is typically here:
```
C:\Users\mweny\AppData\Local\mkcert\rootCA.pem
```

### Step 2: Copy CA to Phone
Transfer `rootCA.pem` to your phone via:
- Email it to yourself
- Cloud storage (Google Drive, OneDrive)
- USB cable
- ADB (Android Debug Bridge)

### Step 3: Install on Android Phone

1. **Open the CA certificate file** on your phone
   - Download and tap the file
   - Android will recognize it as a certificate

2. **Install as System Certificate**
   - You'll see: "Install certificate?"
   - Name it: `AttendSync Dev CA`
   - Choose **User** (not System - that requires rooting)
   - Tap **Install**

3. **Verify Installation**
   - Settings → Security → Trusted Credentials
   - Look for "AttendSync Dev CA" under "User" tab

### Step 4: Test WebAuthn Again
Go back to https://10.209.204.126:5000/biometric-test (or try https://dev.local:5000/biometric-test if you set up DNS)

Click:
- **6. WebAuthn Registration** - Should prompt for fingerprint
- **7. WebAuthn Authentication** - Should verify fingerprint

## Alternative: Use the Client App
Once WebAuthn is working, integrate it into the main app at:
```
https://10.209.204.126:5000/client
```

The "Fingerprint ID" button will use real biometric authentication.

## Troubleshooting

### Still getting "TLS certificate errors"?
- Clear browser cache: Settings → Apps → Browser → Storage → Clear Cache
- Try incognito mode
- Restart phone

### "dev.local not found"?
- Try: https://10.209.204.126:5000 directly
- Or add to phone's local DNS (requires advanced settings)

### Fingerprint not prompting?
- Make sure you have fingerprints enrolled in your phone's Settings
- Try the test page first, not the main app
- Check browser console (F12 on phone) for errors
