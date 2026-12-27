"use client";

import { useEffect, useEffectEvent } from "react";

import { useSocket } from "@/providers/SocketProvider";

import type { Conversation } from "@/types/conversation";

interface ConversationSocketHandlers {
  onNew?: (conversation: Conversation) => void;

  onUpdated?: (conversation: Conversation) => void;

  onDeleted?: (data: unknown) => void;

  onMemberAdded?: (data: unknown) => void;

  onMemberRemoved?: (data: unknown) => void;

  onLeft?: (data: unknown) => void;
}

export function useConversationSocket(
  handlers: ConversationSocketHandlers,
) {
  const { socket, connected } = useSocket();

  const onNew = useEffectEvent(
    (conversation: Conversation) => {
      handlers.onNew?.(conversation);
    },
  );

  const onUpdated = useEffectEvent(
    (conversation: Conversation) => {
      handlers.onUpdated?.(conversation);
    },
  );

  const onDeleted = useEffectEvent(
    (data: unknown) => {
      handlers.onDeleted?.(data);
    },
  );

  const onMemberAdded = useEffectEvent(
    (data: unknown) => {
      handlers.onMemberAdded?.(data);
    },
  );

  const onMemberRemoved = useEffectEvent(
    (data: unknown) => {
      handlers.onMemberRemoved?.(data);
    },
  );

  const onLeft = useEffectEvent(
    (data: unknown) => {
      handlers.onLeft?.(data);
    },
  );

  useEffect(() => {
    if (!socket || !connected) {
      return;
    }

    const handleNew = (
      conversation: Conversation,
    ) => {
      onNew(conversation);
    };

    const handleUpdated = (
      conversation: Conversation,
    ) => {
      onUpdated(conversation);
    };

    const handleDeleted = (data: unknown) => {
      onDeleted(data);
    };

    const handleMemberAdded = (
      data: unknown,
    ) => {
      onMemberAdded(data);
    };

    const handleMemberRemoved = (
      data: unknown,
    ) => {
      onMemberRemoved(data);
    };

    const handleLeft = (data: unknown) => {
      onLeft(data);
    };

    socket.on(
      "conversation:new",
      handleNew,
    );

    socket.on(
      "conversation:updated",
      handleUpdated,
    );

    socket.on(
      "conversation:deleted",
      handleDeleted,
    );

    socket.on(
      "conversation:member:added",
      handleMemberAdded,
    );

    socket.on(
      "conversation:member:removed",
      handleMemberRemoved,
    );

    socket.on(
      "conversation:left",
      handleLeft,
    );

    return () => {
      socket.off(
        "conversation:new",
        handleNew,
      );

      socket.off(
        "conversation:updated",
        handleUpdated,
      );

      socket.off(
        "conversation:deleted",
        handleDeleted,
      );

      socket.off(
        "conversation:member:added",
        handleMemberAdded,
      );

      socket.off(
        "conversation:member:removed",
        handleMemberRemoved,
      );

      socket.off(
        "conversation:left",
        handleLeft,
      );
    };
  }, [
    socket,
    connected,
  ]);
}