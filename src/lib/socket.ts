import {
    io,
    type Socket,
} from "socket.io-client";

import { API_URL } from "./api";
import { authStorage } from "./auth-storage";
import { refreshAccessToken } from "./auth-refresh";

let socket: Socket | null = null;

let refreshTimer:
    | ReturnType<typeof setTimeout>
    | null = null;

let socketRefreshPromise:
    | Promise<void>
    | null = null;

/**
 * Decode JWT expiration.
 *
 * This does NOT verify the token.
 * The server still verifies the JWT.
 */
function getTokenExpiration(
    token: string,
): number | null {
    try {
        const base64Url = token.split(".")[1];
        if (!base64Url) {
            return null;
        }

        const base64 = base64Url
            .replace(/-/g, "+")
            .replace(/_/g, "/")
            .padEnd(Math.ceil(base64Url.length / 4) * 4, "=");

        const payload = JSON.parse(atob(base64));

        if (
            typeof payload.exp !==
            "number"
        ) {
            return null;
        }

        return payload.exp * 1000;
    } catch {
        return null;
    }
}

/**
 * Schedule token refresh.
 */
function scheduleTokenRefresh(
    socket: Socket,
) {
    if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
    }

    const accessToken =
        authStorage.getAccessToken();

    if (!accessToken) {
        return;
    }

    const expiresAt =
        getTokenExpiration(accessToken);

    if (!expiresAt) {
        console.warn(
            "Could not read token expiration",
        );

        return;
    }

    /**
     * Refresh 60 seconds before expiration.
     */
    const refreshIn =
        expiresAt -
        Date.now() -
        60_000;

    /**
     * Never schedule below 5 seconds.
     */
    const delay = Math.max(
        refreshIn,
        5_000,
    );

    refreshTimer = setTimeout(
        async () => {
            await refreshSocketToken(
                socket,
            );
        },
        delay,
    );
}

/**
 * Refresh access token and reconnect
 * the socket with the new token.
 */
async function refreshSocketToken(
    socket: Socket,
) {
    if (socketRefreshPromise) {
        return socketRefreshPromise;
    }

    socketRefreshPromise =
        (async () => {
            try {
                const newAccessToken =
                    await refreshAccessToken();

                /**
                 * Update Socket.IO auth
                 * with the NEW token.
                 */
                socket.auth = {
                    token: newAccessToken,
                };

                /**
                 * Force a new handshake so
                 * the backend authenticateSocket
                 * middleware runs again.
                 */
                if (socket.connected) {
                    socket.disconnect();
                }

                socket.connect();

                /**
                 * Schedule next refresh.
                 */
                scheduleTokenRefresh(
                    socket,
                );
            } catch (error) {
                console.error(
                    "Token refresh failed:",
                    error,
                );

                authStorage.clear();

                socket.disconnect();

                throw error;
            } finally {
                socketRefreshPromise = null;
            }
        })();

    return socketRefreshPromise;
}

/**
 * Setup socket listeners once.
 */
function setupSocketListeners(
    socket: Socket,
) {
    socket.on("connect", () => {
        /**
         * Every successful connection
         * gets a new refresh schedule.
         */
        scheduleTokenRefresh(socket);
    });

    socket.on(
        "disconnect",
        () => {},
    );

    socket.on(
        "connect_error",
        async (error) => {
            console.error(
                "Socket connection error:",
                error.message,
            );

            /**
             * This handles the case where
             * the token expired before our
             * scheduled refresh.
             */
            if (
                error.message ===
                "TOKEN_EXPIRED"
            ) {
                try {
                    await refreshSocketToken(
                        socket,
                    );
                } catch {
                    // Already handled
                }

                return;
            }

            /**
             * Don't refresh an invalid token.
             */
            if (
                error.message ===
                    "INVALID_TOKEN" ||
                error.message ===
                    "UNAUTHORIZED"
            ) {
                authStorage.clear();
                socket.disconnect();
            }
        },
    );
}

export function getSocket(): Socket {
    if (!socket) {
        socket = io(
            API_URL,
            {
                autoConnect: false,
                transports: ["websocket"],
            },
        );

        setupSocketListeners(socket);
    }

    return socket;
}

export function connectSocket():
    Socket | null {
    if (
        typeof window === "undefined" &&
        typeof navigator === "undefined"
    ) {
        return null;
    }

    const accessToken =
        authStorage.getAccessToken();

    if (!accessToken) {
        console.warn(
            "Cannot connect socket: access token missing",
        );

        return null;
    }

    const socket = getSocket();
    const previousToken =
        typeof socket.auth === "object" &&
        socket.auth !== null &&
        "token" in socket.auth
            ? (socket.auth as { token?: string }).token
            : undefined;

    /**
     * Always use the latest token.
     */
    socket.auth = {
        token: accessToken,
    };

    if (socket.connected && previousToken !== accessToken) {
        socket.disconnect();
    }

    if (!socket.connected) {
        socket.connect();
    }

    return socket;
}

export function disconnectSocket(): void {
    if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
    }

    if (!socket) {
        return;
    }

    socket.disconnect();
}