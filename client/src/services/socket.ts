import { io, Socket } from 'socket.io-client';

// Backend Socket.IO server URL (defaults to the same origin / Vite proxy when empty)
const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

/**
 * Shared Socket.IO client instance used for real-time modpack collaboration
 * (presence tracking, live mod additions/removals, voting, and comments).
 * Configured with automatic connection and bounded reconnection retries.
 */
export const socket: Socket = io(SERVER_URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
});
