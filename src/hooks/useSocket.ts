"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { Socket } from "socket.io-client";

import { connectSocket, getSocket } from "@/lib/socket";

export function useSocket() {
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

  useEffect(() => {
    connectSocket();
  }, []);

  return connected ? socket : null;
}
