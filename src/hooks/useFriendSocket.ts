"use client";

import { useEffect, useEffectEvent } from "react";

import { useSocket } from "@/providers/SocketProvider";

import type { Conversation } from "@/types/conversation";

export interface FriendRequestUser {
  id: string;
  username: string;
  profile: {
    displayName: string;
    avatarUrl: string | null;
  } | null;
}

export interface FriendRequest {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "BLOCKED";
  createdAt: string;
  updatedAt: string;
  requester?: FriendRequestUser;
  addressee?: FriendRequestUser;
}

export interface FriendRequestNewPayload {
  friendship: FriendRequest;
}

export interface FriendRequestSentPayload {
  friendship: FriendRequest;
}

export interface FriendRequestAcceptedPayload {
  friendship: FriendRequest;
  conversation: Conversation;
}

export interface FriendRequestRejectedPayload {
  friendshipId: string;
}

export interface FriendRequestCancelledPayload {
  friendshipId: string;
}

export interface FriendErrorPayload {
  message: string;
}

interface FriendSocketHandlers {
  onRequestNew?: (data: FriendRequestNewPayload) => void;

  onRequestSent?: (data: FriendRequestSentPayload) => void;

  onRequestAccepted?: (data: FriendRequestAcceptedPayload) => void;

  onRequestRejected?: (data: FriendRequestRejectedPayload) => void;

  onRequestCancelled?: (data: FriendRequestCancelledPayload) => void;

  onError?: (data: FriendErrorPayload) => void;
}

export function useFriendSocket(handlers: FriendSocketHandlers) {

  const { socket, connected } = useSocket();

  const onRequestNew = useEffectEvent((data: FriendRequestNewPayload) => {
    handlers.onRequestNew?.(data);
  });

  const onRequestSent = useEffectEvent((data: FriendRequestSentPayload) => {
    handlers.onRequestSent?.(data);
  });

  const onRequestAccepted = useEffectEvent(
    (data: FriendRequestAcceptedPayload) => {
      handlers.onRequestAccepted?.(data);
    },
  );

  const onRequestRejected = useEffectEvent(
    (data: FriendRequestRejectedPayload) => {
      handlers.onRequestRejected?.(data);
    },
  );

  const onRequestCancelled = useEffectEvent(
    (data: FriendRequestCancelledPayload) => {
      handlers.onRequestCancelled?.(data);
    },
  );

  const onError = useEffectEvent((data: FriendErrorPayload) => {
    handlers.onError?.(data);
  });

  useEffect(() => {
    if (!socket || !connected) {
      return;
    }

    const handleRequestNew = (data: FriendRequestNewPayload) => {
      onRequestNew(data);
    };

    const handleRequestSent = (data: FriendRequestSentPayload) => {
      onRequestSent(data);
    };

    const handleRequestAccepted = (data: FriendRequestAcceptedPayload) => {
      onRequestAccepted(data);
    };

    const handleRequestRejected = (data: FriendRequestRejectedPayload) => {
      onRequestRejected(data);
    };

    const handleRequestCancelled = (data: FriendRequestCancelledPayload) => {
      onRequestCancelled(data);
    };

    const handleError = (data: FriendErrorPayload) => {
      onError(data);
    };

    socket.on("friend:request:new", handleRequestNew);

    socket.on("friend:request:sent", handleRequestSent);

    socket.on("friend:request:accepted", handleRequestAccepted);

    socket.on("friend:request:rejected", handleRequestRejected);

    socket.on("friend:request:cancelled", handleRequestCancelled);

    socket.on("friend:error", handleError);

    return () => {
      socket.off("friend:request:new", handleRequestNew);

      socket.off("friend:request:sent", handleRequestSent);

      socket.off("friend:request:accepted", handleRequestAccepted);

      socket.off("friend:request:rejected", handleRequestRejected);

      socket.off("friend:request:cancelled", handleRequestCancelled);

      socket.off("friend:error", handleError);
    };
  }, [socket, connected]);
}
