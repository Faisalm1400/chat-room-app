import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type { Socket } from "socket.io-client";

import { useAuth } from "@/providers/AuthProvider";

import {
  getSocket,
  connectSocket,
  disconnectSocket,
} from "@/lib/socket";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
}

const SocketContext =
  createContext<SocketContextValue | null>(null);

export function SocketProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, loading } = useAuth();

  const [socket] = useState<Socket | null>(() =>
    typeof window === "undefined" && typeof navigator === "undefined"
      ? null
      : getSocket(),
  );

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!socket) {
        return () => {};
      }

      const handleConnect = () => {
        onStoreChange();
      };

      const handleDisconnect = () => {
        onStoreChange();
      };

      const handleConnectError = () => {
        onStoreChange();
      };

      socket.on("connect", handleConnect);
      socket.on("disconnect", handleDisconnect);
      socket.on("connect_error", handleConnectError);

      return () => {
        socket.off("connect", handleConnect);
        socket.off("disconnect", handleDisconnect);
        socket.off("connect_error", handleConnectError);
      };
    },
    [socket],
  );

  const getSnapshot = useCallback(
    () => socket?.connected ?? false,
    [socket],
  );

  const connected = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => false,
  );

  /**
   * Connect / disconnect based on
   * authentication state.
   */
  useEffect(() => {
    if (loading || !socket) {
      return;
    }

    if (!user) {
      disconnectSocket();
      return;
    }

    connectSocket();
  }, [user, loading, socket]);

  const value = useMemo<SocketContextValue>(
    () => ({
      socket,
      connected,
    }),
    [socket, connected],
  );

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context =
    useContext(SocketContext);

  if (!context) {
    throw new Error(
      "useSocket must be used inside SocketProvider",
    );
  }

  return context;
}
