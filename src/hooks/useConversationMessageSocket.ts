
"use client";

import {
  useEffect,
  useEffectEvent,
} from "react";

import { useSocket } from "@/providers/SocketProvider";

import type { Message } from "./useMessageSocket";

interface ConversationMessageSocketHandlers {
  onNewMessage?: (
    message: Message,
  ) => void;
}

export function useConversationMessageSocket(
  handlers: ConversationMessageSocketHandlers,
) {
  const {
    socket,
    connected,
  } = useSocket();

  const onNewMessage = useEffectEvent(
    (message: Message) => {
      handlers.onNewMessage?.(message);
    },
  );

  useEffect(() => {
    if (!socket || !connected) {
      return;
    }

    const handleNewMessage = (
      message: Message,
    ) => {
      onNewMessage(message);
    };

    socket.on(
      "message:new",
      handleNewMessage,
    );

    return () => {
      socket.off(
        "message:new",
        handleNewMessage,
      );
    };
  }, [
    socket,
    connected,
  ]);
}
