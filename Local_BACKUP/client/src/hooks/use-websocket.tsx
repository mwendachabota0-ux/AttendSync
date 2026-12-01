import { useEffect, useState, useRef, useCallback } from "react";
import { configService } from "@/lib/config-service";

export interface WebSocketMessage {
  event: string;
  data: any;
}

export function useWebSocket(
  onMessage?: (message: WebSocketMessage) => void,
  onConnect?: () => void,
  onDisconnect?: () => void
) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      // Use dynamic configuration service
      const config = configService.getConfig();
      if (!config) {
        // If config is not available, wait for it and try again
        configService.detectServerConfig().then(() => {
          setTimeout(connect, 100);
        });
        return;
      }

      const ws = new WebSocket(config.wsUrl);

      ws.onopen = () => {
        setIsConnected(true);
        onConnect?.();
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as WebSocketMessage;
          onMessage?.(message);
        } catch (err) {
          console.error("Failed to parse WebSocket message:", err);
        }
      };

      ws.onerror = (error) => {
        console.error("WebSocket error:", error);
      };

      ws.onclose = () => {
        setIsConnected(false);
        onDisconnect?.();
        // Attempt to reconnect after 3 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 3000);
      };

      wsRef.current = ws;
    } catch (err) {
      console.error("Failed to create WebSocket connection:", err);
    }
  }, [onMessage, onConnect, onDisconnect]);

  useEffect(() => {
    // Initialize config and connect
    const initializeAndConnect = async () => {
      await configService.detectServerConfig();
      connect();
    };
    
    initializeAndConnect();

    // Listen for config changes
    const unsubscribe = configService.onConfigChange(() => {
      // Reconnect when config changes
      if (wsRef.current) {
        wsRef.current.close();
      }
      connect();
    });

    return () => {
      unsubscribe();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  const send = useCallback((event: string, data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, data }));
    }
  }, []);

  return {
    isConnected,
    send,
    ws: wsRef.current,
  };
}
