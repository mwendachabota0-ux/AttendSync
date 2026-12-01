# AttendSync Development Roadmap

## Overview
This roadmap outlines the progression from mock data layer to a fully functional full-stack application with real database persistence and WebAuthn integration.

---

## Phase 1: Database & Storage Layer
**Goal**: Replace mock localStorage with real PostgreSQL persistence

### Tasks
- [ ] **1.1 - Database Schema Expansion**
  - Extend `shared/schema.ts` with additional tables:
    - `sessions` - Store active/completed attendance sessions
    - `submissions` - Store check-in submissions with timestamps
    - `chat_messages` - Store session chat history
    - `registered_faces` - Store biometric face data (for future)
  - Add necessary indexes for performance
  - Run `npx drizzle-kit push:pg` to apply changes

- [ ] **1.2 - Implement DatabaseStorage Class**
  - Location: `server/storage.ts`
  - Replace `MemStorage` implementation with `DatabaseStorage`
  - Implement CRUD methods:
    - `insertSession()`
    - `getSession()`
    - `updateSession()`
    - `getSubmissions()`
    - `insertSubmission()`
    - `getChatMessages()`
    - `insertChatMessage()`
  - Add transaction support for data consistency

- [ ] **1.3 - Verify Database Connection**
  - Test Drizzle ORM connection to PostgreSQL
  - Validate schema migrations
  - Create seed data for testing

---

## Phase 2: API Routes Implementation
**Goal**: Replace mock-network.ts interceptors with real Express endpoints

### Tasks
- [ ] **2.1 - Session Management Endpoints**
  - Location: `server/routes.ts`
  - `POST /api/sessions` - Create new attendance session
  - `GET /api/sessions/:id` - Fetch session details
  - `PATCH /api/sessions/:id` - Update session status (active/paused/closed)
  - `GET /api/sessions` - List user's sessions
  - Response validation with Zod schemas

- [ ] **2.2 - Check-in Endpoints**
  - `POST /api/checkins` - Submit attendance check-in
  - `GET /api/checkins/:sessionId` - Fetch all submissions for a session
  - `PATCH /api/checkins/:id` - Override attendance status
  - Data validation (required fields, uniqueness, timestamps)

- [ ] **2.3 - Chat Endpoints**
  - `POST /api/chat` - Send message during session
  - `GET /api/chat/:sessionId` - Fetch chat history
  - Real-time update preparation (WebSocket ready)

- [ ] **2.4 - User/Auth Endpoints**
  - `POST /api/auth/register` - User registration
  - `POST /api/auth/login` - User login
  - `GET /api/auth/me` - Get current user
  - Session/JWT token management

- [ ] **2.5 - Error Handling & Logging**
  - Standardize API error responses
  - Add request/response logging
  - Implement rate limiting

---

## Phase 3: Frontend Integration
**Goal**: Replace mock data with real API calls

### Tasks
- [ ] **3.1 - Remove Mock Network Layer**
  - Location: `client/src/lib/mock-network.ts`
  - Remove or archive localStorage-based mock data
  - Update `queryClient.ts` to point to real endpoints

- [ ] **3.2 - Update React Query Hooks**
  - Replace mock query functions with real API calls
  - Add proper error handling and retry logic
  - Implement loading states and optimistic updates

- [ ] **3.3 - Test Host Flow**
  - Create session form submission
  - Display real session data
  - Submit real check-ins
  - View real submissions

- [ ] **3.4 - Test Client Flow**
  - Join session with real sessionId
  - Submit attendance with real data persistence
  - View chat messages in real-time

---

## Phase 4: WebAuthn Biometric Integration
**Goal**: Implement face recognition and fingerprint authentication

### Tasks
- [ ] **4.1 - WebAuthn Registration Backend**
  - Location: `server/routes.ts`
  - `POST /api/webauthn/register/options` - Generate registration challenge
  - `POST /api/webauthn/register/verify` - Verify and store credential
  - Implement credential storage with `@simplewebauthn/server`

- [ ] **4.2 - WebAuthn Authentication Backend**
  - `POST /api/webauthn/authenticate/options` - Generate auth challenge
  - `POST /api/webauthn/authenticate/verify` - Verify authenticator response
  - Link authentication to check-in submissions

- [ ] **4.3 - Database Schema for Biometrics**
  - Add `webauthn_credentials` table in `shared/schema.ts`
  - Store public key, counter, transports, and user metadata
  - Add biometric verification flags to submissions

- [ ] **4.4 - Frontend WebAuthn UI**
  - Location: `client/src/pages/Client.tsx`
  - "Register Face/Fingerprint" button
  - "Verify with Biometrics" during check-in
  - Fallback for unsupported devices
  - Implement with `@simplewebauthn/browser`

- [ ] **4.5 - Testing & Security**
  - Test on supported devices (Android, iOS, Windows Hello)
  - Validate credential attestation
  - Implement CORS for WebAuthn

---

## Phase 5: Network & Deployment
**Goal**: Enable LAN access and prepare for production

### Tasks
- [ ] **5.1 - Network Configuration**
  - Update `vite.config.ts` - Bind server to `0.0.0.0`
  - Configure CORS for local network IPs
  - Test firewall rules on Windows

- [ ] **5.2 - Client Network Access**
  - Document local IP discovery (run `ipconfig`)
  - Test phone/tablet access from same Wi-Fi
  - Validate form submissions from multiple clients

- [ ] **5.3 - Data Export**
  - Generate CSV/Excel export of submissions
  - Create attendance summary reports
  - Implement on Host dashboard

- [ ] **5.4 - Deployment Preparation**
  - Build frontend bundle: `npm run build`
  - Serve static files from Express
  - Create startup script for Windows

---

## Dependency Tracking

### Already Installed
- ✅ Express.js
- ✅ Drizzle ORM with PostgreSQL support
- ✅ React Query
- ✅ @simplewebauthn/server & @simplewebauthn/browser
- ✅ React Hook Form

### To Verify
- [ ] Node.js version >= 18
- [ ] PostgreSQL 15+
- [ ] TypeScript compilation

---

## Testing Checklist

### Unit Tests
- [ ] Storage layer CRUD operations
- [ ] API endpoint validation
- [ ] WebAuthn challenge generation

### Integration Tests
- [ ] Host creates session → stored in DB
- [ ] Client submits check-in → appears in host dashboard
- [ ] Face registration → stored credential
- [ ] Biometric authentication → verified check-in

### E2E Tests
- [ ] Full host flow: Create → Manage → Export
- [ ] Full client flow: Join → Register face → Check in
- [ ] Multi-client simultaneous submissions

---

## Success Criteria

✅ **Phase 1 Complete**: All data persists in PostgreSQL  
✅ **Phase 2 Complete**: All API endpoints functional and tested  
✅ **Phase 3 Complete**: Frontend fully integrated with real APIs  
✅ **Phase 4 Complete**: WebAuthn registration and authentication working  
✅ **Phase 5 Complete**: LAN access enabled, deployable on Windows  

---

## Notes & Constraints
- Use localhost during development (`http://localhost:5000`)
- PostgreSQL must be running before starting server
- WebAuthn requires HTTPS in production (use HTTP for localhost)
- localStorage mock data should be archived (not deleted) for reference

