"use client";

import { useEffect } from "react";

import { useSocket } from "@/providers/SocketProvider";

export function useConversationRoom(
  conversationId: string | null,
) {
  const {
    socket,
    connected,
  } = useSocket();

  useEffect(() => {
    if (
      !socket ||
      !connected ||
      !conversationId
    ) {
      return;
    }

    socket.emit(
      "conversation:join",
      {
        conversationId,
      },
      () => {},
    );

    return () => {
      if (!socket.connected) {
        return;
      }

      socket.emit(
        "conversation:room:leave",
        {
          conversationId,
        },
      );
    };
  }, [
    socket,
    connected,
    conversationId,
  ]);
}