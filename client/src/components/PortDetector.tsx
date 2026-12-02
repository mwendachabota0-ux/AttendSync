import React, { useState, useEffect } from 'react';
import { useServerConfig } from '@/lib/config-service';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RefreshCw, Server, Wifi } from 'lucide-react';

export function PortDetector() {
  const { config, loading, error, refresh } = useServerConfig();
  const [isVisible, setIsVisible] = useState(false);

  // Only show in development
  useEffect(() => {
    setIsVisible(process.env.NODE_ENV === 'development');
  }, []);

  if (!isVisible || loading) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Card className="p-4 shadow-lg border-2 bg-background/95 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-green-500" />
            <span className="text-xs font-mono">Server: {config?.serverPort || 'N/A'}</span>
          </div>
          
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-blue-500" />
            <span className="text-xs font-mono">Client: {config?.clientPort || 'N/A'}</span>
          </div>

          {config?.serverIp && (
            <Badge variant="outline" className="text-xs">
              {config.serverIp}
            </Badge>
          )}

          <Button
            size="sm"
            variant="ghost"
            onClick={refresh}
            className="h-6 w-6 p-0"
          >
            <RefreshCw className="w-3 h-3" />
          </Button>
        </div>

        {error && (
          <div className="mt-2 text-xs text-destructive">
            Config Error: {error}
          </div>
        )}
      </Card>
    </div>
  );
}
