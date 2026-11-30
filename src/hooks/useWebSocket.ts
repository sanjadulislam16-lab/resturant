import { useEffect, useRef, useState } from 'react';

export interface WsMessage {
  event: string;
  payload: unknown;
  timestamp?: string;
}

export function useWebSocket(onEvent: (msg: WsMessage) => void) {
  const [connected, setConnected] = useState(false);
  const [realtimeMode, setRealtimeMode] = useState<'websocket' | 'polling'>('websocket');
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCleanup = false;
    let failCount = 0;

    const connect = () => {
      if (closedByCleanup) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        failCount = 0;
        setConnected(true);
        setRealtimeMode('websocket');
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as WsMessage;
          handlerRef.current(parsed);
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        setConnected(false);
        failCount += 1;
        setRealtimeMode('polling');
        if (!closedByCleanup && failCount < 3) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    // Check backend capability first so serverless environments (Vercel/Netlify) skip failing WS attempts
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mode?: string } | null) => {
        if (closedByCleanup) return;
        if (data?.mode !== 'realtime-ws') {
          setConnected(false);
          setRealtimeMode('polling');
          return;
        }
        connect();
      })
      .catch(() => {
        if (!closedByCleanup) {
          setConnected(false);
          setRealtimeMode('polling');
        }
      });

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return { connected, realtimeMode };
}
