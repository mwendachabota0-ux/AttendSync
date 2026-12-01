# Dynamic Port Configuration System

AttendSync now uses a dynamic port detection system that automatically finds available ports and broadcasts the configuration throughout the application.

## How It Works

### 1. Automatic Port Detection
- The system automatically detects available ports for both server and client
- No more hardcoded port numbers that can cause conflicts
- Services start on the first available port in their range

### 2. Configuration Service
- `configService` (`client/src/lib/config-service.ts`) manages dynamic configuration
- Automatically detects server configuration via `/api/server-info` endpoint
- Broadcasts configuration changes to all components
- Provides fallback configurations if detection fails

### 3. WebSocket Integration
- WebSocket connections use dynamic configuration
- Automatically reconnects when configuration changes
- No more hardcoded WebSocket URLs

### 4. Development Tools
- `PortDetector` component shows current port configuration in development
- Only visible in development mode
- Shows server port, client port, and IP address

## Usage

### Starting the Application

#### Option 1: Dynamic Startup (Recommended)
```bash
npm run dev:dynamic
```
This PowerShell script:
- Automatically finds available ports
- Sets environment variables
- Starts both server and client
- Monitors both services

#### Option 2: Manual Startup
```bash
# Start server on any available port
PORT=3001 npm run dev

# Start client with server port configuration
SERVER_PORT=3001 npm run dev:client
```

### Environment Variables

- `SERVER_PORT`: Port the backend server is running on
- `CLIENT_PORT`: Port the frontend client is running on (optional)
- `PORT`: Server port (used by the Express server)

### Port Ranges

- **Server**: 3001-3010 (default: 3001)
- **Client**: 5000-5010 (default: 5000)

## Configuration Service API

### `useServerConfig()` Hook
```tsx
import { useServerConfig } from '@/lib/config-service';

const { config, loading, error, refresh } = useServerConfig();
```

Returns:
- `config`: Server configuration object
- `loading`: Boolean indicating if configuration is loading
- `error`: Error message if configuration fails
- `refresh`: Function to refresh configuration

### Configuration Object
```typescript
interface ServerConfig {
  serverIp: string;      // Server IP address
  serverPort: number;    // Server port
  protocol: string;      // http or https
  clientPort: number;    // Client port
  wsUrl: string;         // WebSocket URL
  apiUrl: string;        // API base URL
  baseUrl: string;       // Base URL for sharing
}
```

## Migration from Static Ports

### Before (Static)
```typescript
const [serverInfo, setServerInfo] = useState<{ serverIp: string; serverPort: number } | null>(null);

useEffect(() => {
  const fetchServerInfo = async () => {
    const res = await fetch("/api/server-info");
    const data = await res.json();
    setServerInfo(data);
  };
  fetchServerInfo();
}, []);

const shareUrl = serverInfo 
  ? `${serverInfo.protocol || 'https'}://${serverInfo.serverIp}:${serverInfo.serverPort}/client`
  : window.location.href;
```

### After (Dynamic)
```typescript
import { useServerConfig } from '@/lib/config-service';

const { config: serverConfig } = useServerConfig();

const shareUrl = serverConfig 
  ? `${serverConfig.baseUrl}/client`
  : window.location.href;
```

## Benefits

1. **No Port Conflicts**: Automatically finds available ports
2. **Zero Configuration**: Works out of the box
3. **Development Friendly**: Shows port information in dev mode
4. **Production Ready**: Falls back gracefully in production
5. **Hot Reloadable**: Configuration updates automatically
6. **Type Safe**: Full TypeScript support

## Troubleshooting

### WebSocket Connection Issues
- Check the PortDetector component in development
- Ensure server is running before starting client
- Verify `/api/server-info` endpoint is accessible

### Port Detection Failures
- The system falls back to default ports (3001, 5000)
- Check if ports are blocked by firewall
- Try running with `npm run dev:dynamic` for automatic detection

### Configuration Not Updating
- Call `refresh()` from the `useServerConfig` hook
- Check browser console for configuration errors
- Verify server is responding to `/api/server-info`

## File Structure

```
client/src/
├── lib/
│   └── config-service.ts     # Main configuration service
├── hooks/
│   └── use-websocket.tsx     # Updated to use dynamic config
├── components/
│   └── PortDetector.tsx      # Development port display
└── pages/
    ├── Client.tsx            # Updated to use dynamic config
    └── Host.tsx              # Updated to use dynamic config

vite.config.ts                # Updated proxy configuration
start-dynamic.ps1            # Dynamic startup script
```
