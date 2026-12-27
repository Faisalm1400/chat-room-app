"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";

import { useSocket } from "@/providers/SocketProvider";

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
  updatedAt: string;

  [key: string]: unknown;
}

interface MessageResponse {
  success: boolean;
  message?: string;
  data?: Message;
}

interface ReadResponse {
  success: boolean;
  message?: string;
  data?: {
    messageId: string;
    read: boolean;
    allMembersRead: boolean;
    deleteAfterReadAt: string | null;
  };
}

interface SendMessageInput {
  conversationId: string;
  content: string;
  [key: string]: unknown;
}

interface UpdateMessageInput {
  messageId: string;
  content: string;
}

interface JoinConversationResponse {
  success: boolean;
  message?: string;
  conversationId?: string;
}

export interface MessageReadData {
  conversationId: string;
  messageId: string;
  data: {
    messageId: string;
    read: boolean;
    allMembersRead: boolean;
    deleteAfterReadAt: string | null;
  };
}

interface MessageSocketHandlers {
  onNewMessage?: (message: Message) => void;
  onMessageRead?: (data: MessageReadData) => void;
  onMessageUpdated?: (message: Message) => void;
  onMessageDeleted?: (data: unknown) => void;
}

const ACK_TIMEOUT_MS = 10_000;

function emitWithAck<T extends { success: boolean; message?: string }>(
  socket: Socket | null,
  connected: boolean,
  event: string,
  payload: unknown,
): Promise<T> {
  return new Promise((resolve) => {
    if (!socket || !connected) {
      resolve({
        success: false,
        message: "Socket is not connected",
      } as T);
      return;
    }

    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      socket.off("disconnect", handleDisconnect);
    };

    const handleDisconnect = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        success: false,
        message: "Socket disconnected before acknowledgement",
      } as T);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        success: false,
        message: "Request timed out",
      } as T);
    }, ACK_TIMEOUT_MS);

    socket.once("disconnect", handleDisconnect);

    socket.emit(event, payload, (response: T) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(response);
    });
  });
}

export function useMessageSocket(
  conversationId: string | null,
  handlers?: MessageSocketHandlers,
) {
  const { socket, connected } = useSocket();

  /**
   * Keep the latest handlers without
   * forcing socket listeners to be
   * recreated on every render.
   */
  const handlersRef = useRef<MessageSocketHandlers | undefined>(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  /**
   * Join conversation room
   */
  useEffect(() => {
    if (!socket || !connected || !conversationId) {
      return;
    }

    socket.emit(
      "conversation:join",
      {
        conversationId,
      },
      (response: JoinConversationResponse) => {
        if (!response.success) {
          console.error("Failed to join conversation:", response.message);
        }
      },
    );

    return () => {
      if (!socket.connected) {
        return;
      }

      socket.emit("conversation:leave", {
        conversationId,
      });
    };
  }, [socket, connected, conversationId]);

  /**
   * Send message
   */
  const sendMessage = useCallback(
    (input: SendMessageInput): Promise<MessageResponse> => {
      return emitWithAck<MessageResponse>(
        socket,
        connected,
        "message:send",
        input,
      );
    },
    [socket, connected],
  );

  /**
   * Mark message as read
   */
  const markAsRead = useCallback(
    (messageId: string): Promise<ReadResponse> => {
      if (!conversationId) {
        return Promise.resolve({
          success: false,
          message: "Conversation ID is required",
        });
      }

      return emitWithAck<ReadResponse>(socket, connected, "message:read", {
        conversationId,
        messageId,
      });
    },
    [socket, connected, conversationId],
  );

  /**
   * Update message
   */
  const updateMessage = useCallback(
    (input: UpdateMessageInput): Promise<MessageResponse> => {
      if (!conversationId) {
        return Promise.resolve({
          success: false,
          message: "Conversation ID is required",
        });
      }

      return emitWithAck<MessageResponse>(
        socket,
        connected,
        "message:update",
        {
          conversationId,
          ...input,
        },
      );
    },
    [socket, connected, conversationId],
  );

  /**
   * Delete message
   */
  const deleteMessage = useCallback(
    (messageId: string): Promise<MessageResponse> => {
      if (!conversationId) {
        return Promise.resolve({
          success: false,
          message: "Conversation ID is required",
        });
      }

      return emitWithAck<MessageResponse>(
        socket,
        connected,
        "message:delete",
        {
          conversationId,
          messageId,
        },
      );
    },
    [socket, connected, conversationId],
  );

  /**
   * Register incoming message events.
   *
   * IMPORTANT:
   * Do not depend on `handlers` here.
   * handlers is stored in a ref.
   */
  useEffect(() => {
    if (!socket || !connected || !conversationId) {
      return;
    }

    const handleNewMessage = (message: Message) => {
      if (message.conversationId !== conversationId) {
        return;
      }

      handlersRef.current?.onNewMessage?.(message);
    };

    const handleMessageRead = (data: MessageReadData) => {
      if (data.conversationId !== conversationId) {
        return;
      }

      handlersRef.current?.onMessageRead?.(data);
    };

    const handleMessageUpdated = (message: Message) => {
      if (message.conversationId !== conversationId) {
        return;
      }

      handlersRef.current?.onMessageUpdated?.(message);
    };

    const handleMessageDeleted = (data: unknown) => {
      if (
        data &&
        typeof data === "object" &&
        "conversationId" in data &&
        data.conversationId &&
        data.conversationId !== conversationId
      ) {
        return;
      }

      handlersRef.current?.onMessageDeleted?.(data);
    };

    socket.on("message:new", handleNewMessage);

    socket.on("message:read:update", handleMessageRead);

    socket.on("message:updated", handleMessageUpdated);

    socket.on("message:deleted", handleMessageDeleted);

    return () => {
      socket.off("message:new", handleNewMessage);

      socket.off("message:read:update", handleMessageRead);

      socket.off("message:updated", handleMessageUpdated);

      socket.off("message:deleted", handleMessageDeleted);
    };
  }, [socket, connected, conversationId]);

  return {
    connected,
    sendMessage,
    markAsRead,
    updateMessage,
    deleteMessage,
  };
}
