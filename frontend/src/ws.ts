import { useEvents } from "./store";
import type { Event } from "./types";

const WS_URL = "ws://localhost:8000/ws";

let socket: WebSocket | null = null;
let retry = 0;
let reconnectTimer: number | null = null;

export function connect(): void {
  const { setStatus, setError, append } = useEvents.getState();

  if (socket && socket.readyState === WebSocket.OPEN) return;

  setStatus("connecting");
  socket = new WebSocket(WS_URL);

  socket.onopen = () => {
    retry = 0;
    setError(null);
    setStatus("open");
  };

  socket.onmessage = (msg) => {
    try {
      const ev = JSON.parse(msg.data) as Event;
      append(ev);
    } catch (e) {
      setError(`bad message: ${String(e)}`);
    }
  };

  socket.onerror = () => {
    setError("websocket error");
  };

  socket.onclose = () => {
    setStatus("closed");
    socket = null;
    const delay = Math.min(1000 * 2 ** retry, 10000);
    retry += 1;
    if (reconnectTimer) window.clearTimeout(reconnectTimer);
    reconnectTimer = window.setTimeout(connect, delay);
  };
}
