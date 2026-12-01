import React from 'react';

interface ServerConfig {
  serverIp: string;
  serverPort: number;
  protocol: string;
  clientPort: number;
  wsUrl: string;
  apiUrl: string;
  baseUrl: string;
}

class ConfigService {
  private config: ServerConfig | null = null;
  private listeners: ((config: ServerConfig) => void)[] = [];

  async detectServerConfig(): Promise<ServerConfig> {
    if (this.config) {
      return this.config;
    }

    try {
      // First, try to get server info from the API
      const response = await fetch('/api/server-info');
      if (response.ok) {
        const serverInfo = await response.json();
        
        // Get current client port from window location
        const clientPort = parseInt(window.location.port) || 5000;
        
        // Determine WebSocket URL based on current location
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        // API URL uses relative path (will be proxied)
        const apiUrl = '/api';
        
        // Base URL for sharing
        const baseUrl = `${serverInfo.protocol || 'http'}://${serverInfo.serverIp}:${serverInfo.serverPort}`;
        
        this.config = {
          serverIp: serverInfo.serverIp,
          serverPort: serverInfo.serverPort,
          protocol: serverInfo.protocol || 'http',
          clientPort,
          wsUrl,
          apiUrl,
          baseUrl
        };
        
        // Notify all listeners
        this.listeners.forEach(listener => listener(this.config!));
        
        return this.config;
      }
    } catch (error) {
      console.warn('Failed to fetch server info, using fallback configuration:', error);
    }

    // Fallback configuration
    const clientPort = parseInt(window.location.port) || 5000;
    const fallbackConfig: ServerConfig = {
      serverIp: window.location.hostname,
      serverPort: 3001,
      protocol: window.location.protocol.replace(':', ''),
      clientPort,
      wsUrl: `${window.location.protocol.replace(':', 'ws:')}//${window.location.host}/ws`,
      apiUrl: '/api',
      baseUrl: `${window.location.protocol}//${window.location.hostname}:3001`
    };
    
    this.config = fallbackConfig;
    this.listeners.forEach(listener => listener(this.config!));
    
    return fallbackConfig;
  }

  getConfig(): ServerConfig | null {
    return this.config;
  }

  onConfigChange(listener: (config: ServerConfig) => void): () => void {
    this.listeners.push(listener);
    
    // If config is already available, call listener immediately
    if (this.config) {
      listener(this.config);
    }
    
    // Return unsubscribe function
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  async refreshConfig(): Promise<ServerConfig> {
    this.config = null;
    return this.detectServerConfig();
  }
}

// Singleton instance
export const configService = new ConfigService();

// React hook for using config
export function useServerConfig() {
  const [config, setConfig] = React.useState<ServerConfig | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const loadConfig = async () => {
      try {
        setLoading(true);
        setError(null);
        const serverConfig = await configService.detectServerConfig();
        setConfig(serverConfig);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load configuration');
      } finally {
        setLoading(false);
      }
    };

    loadConfig();
    unsubscribe = configService.onConfigChange(setConfig);

    return () => {
      unsubscribe?.();
    };
  }, []);

  return { config, loading, error, refresh: () => configService.refreshConfig() };
}

export type { ServerConfig };
