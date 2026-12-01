# AttendSync: Full-Stack Implementation Roadmap

Follow these stages to convert this prototype into a functional local application on Windows.

## Stage 1: Local Environment & Verification
1. **Download & Extract**: Move the `ALL` folder to your C: drive (e.g., `C:\Projects\AttendSync`).
2. **Terminal**: Open PowerShell in that directory.
3. **Install Dependencies**: 
   ```powershell
   npm install
   ```
4. **Vite Verification**: Run `npm run dev`. Ensure the frontend loads at `http://localhost:5000`.

## Stage 2: Database Layer (PostgreSQL)
1. **Install Postgres**: Install PostgreSQL 15+ on Windows.
2. **Create Database**: Open `pgAdmin` and create a database named `attendsync`.
3. **Environment**: Create a file named `.env` in the root:
   ```env
   DATABASE_URL=postgres://postgres:[YOUR_PASSWORD]@localhost:5432/attendsync
   NODE_ENV=development
   ```
4. **Schema Sync**: Push the existing definitions in `shared/schema.ts` to your DB:
   ```powershell
   npx drizzle-kit push:pg
   ```

## Stage 3: Replacing Mock API Logic
Currently, `client/src/lib/mock-network.ts` intercepts all requests. To go full-stack:
1. **Frontend**: Open `client/src/lib/queryClient.ts`. Ensure it points to your local server (usually same origin).
2. **Backend**: Open `server/routes.ts`. You must write the POST handlers for `/api/sessions` and `/api/checkins` using the `storage` variable (which uses Drizzle).
3. **Storage**: In `server/storage.ts`, swap the `MemStorage` class for the `DatabaseStorage` class (already partially scaffolded).

## Stage 4: Network Access (LAN & Public)
To allow phones on your Wi-Fi to connect:
1. **Firewall**: Open Windows Defender Firewall and allow Port 5000 (Inbound Rule).
2. **Local IP**: Find your PC's IP (run `ipconfig` in PowerShell). It usually looks like `192.168.1.XX`.
3. **Server Binding**: Ensure your server binds to `0.0.0.0` instead of `localhost` in `vite.config.ts` or your express `app.listen`.
4. **Access**: On your phone's browser, go to `http://192.168.1.XX:5000`.

## Stage 5: Real WebAuthn Biometrics
WebAuthn (Face/Fingerprint) requires specific libraries and a secure context.

1. **Install Biometric Dependencies**:
   ```powershell
   npm install @simplewebauthn/server @simplewebauthn/browser
   ```

2. **Backend implementation (server/routes.ts)**:
   - Use `@simplewebauthn/server` to generate registration/authentication options.
   - Store the "Credential Public Key" and "Counter" in your Postgres database linked to the user.
   - **Crucial**: The `rpID` in your configuration MUST be your PC's IP address (e.g., `192.168.1.XX`) for LAN access.

3. **Frontend implementation (client/src/pages/Client.tsx)**:
   - Use `startRegistration` and `startAuthentication` from `@simplewebauthn/browser`.
   - These functions trigger the native Windows Hello or mobile biometric prompt.

4. **HTTPS is Mandatory**:
   - WebAuthn will not initialize over `http://`.
   - Use `mkcert` as described in Stage 4 to provide a valid certificate for your local IP.
   - If using `ngrok`, use the provided `https://` URL.

## Stage 6: Real-time Communication
1. **WebSockets**: The chat currently uses a mock interval. Replace this in `server/index.ts` by initializing a `ws` server.
2. **Broadcasting**: In `server/routes.ts`, when a message is posted, broadcast it to all connected clients in that session room.
