/** One port for the game files and the live messages. */
export const SERVER_PORT = 8080;

/** The path the browser opens its WebSocket on. */
export const SOCKET_PATH = '/ws';

/** How long a player whose connection drops keeps their place in a room (spec §9). */
export const DROP_GRACE_SECONDS = 60;
