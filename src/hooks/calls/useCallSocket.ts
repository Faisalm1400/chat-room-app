"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";

import { openCallInNewTab } from "@/lib/call-tab";
import type {
  Call,
  CallSignalPayload,
  CallState,
  CallType,
  IncomingCallPayload,
  InitiateCallPayload,
  InitiateCallResponse,
} from "@/types/call.types";

const initialState: CallState = {
  activeCall: null,
  incomingCall: null,
  outgoingCall: null,
  isConnecting: false,
  error: null,
};

const CALL_ACK_TIMEOUT_MS = 10_000;

interface CallEventPayload {
  callId?: string;
  message?: string;
}

function matchesCallId(state: CallState, callId?: string): boolean {
  if (!callId) return true;

  return (
    state.activeCall?.id === callId ||
    state.outgoingCall?.id === callId ||
    state.incomingCall?.callId === callId
  );
}

export function useCallSocket(socket: Socket | null) {
  const [state, setState] = useState<CallState>(initialState);
  const stateRef = useRef<CallState>(state);
  const pendingTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const clearPendingTimers = useCallback(() => {
    pendingTimersRef.current.forEach((timer) => clearTimeout(timer));
    pendingTimersRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimers();
    };
  }, [clearPendingTimers]);

  useEffect(() => {
    if (!socket) return;

    const handleIncomingCall = (payload: IncomingCallPayload) => {
      setState((prev) => ({
        ...prev,
        incomingCall: payload,
        outgoingCall: null,
        error: null,
      }));
    };

    const handleCallAccepted = (payload: {
      callId: string;
      userId: string;
    }) => {
      const current = stateRef.current;
      if (current.activeCall?.id === payload.callId) {
        return;
      }

      if (!current.outgoingCall || current.outgoingCall.id !== payload.callId) {
        console.warn("[CALL] Outgoing call not found or ID mismatch");
        return;
      }

      const acceptedCall: Call = {
        ...current.outgoingCall,
        status: "ACCEPTED",
      };

      const isAlreadyOnCallRoute =
        typeof window !== "undefined" &&
        typeof window.location?.pathname === "string" &&
        window.location.pathname.startsWith("/call/");

      if (!isAlreadyOnCallRoute) {
        const opened = openCallInNewTab({
          role: "caller",
          callId: acceptedCall.id,
          call: acceptedCall,
          createdAt: Date.now(),
        });

        if (opened) {
          setState((prev) => ({
            ...prev,
            outgoingCall: null,
            incomingCall: null,
            activeCall: null,
            isConnecting: false,
            error: null,
          }));
          return;
        }
      }

      setState((prev) => ({
        ...prev,
        activeCall: acceptedCall,
        outgoingCall: null,
        incomingCall: null,
        isConnecting: false,
        error: null,
      }));
    };

    const handleCallRejected = (payload?: CallEventPayload) => {
      setState((prev) => {
        if (!matchesCallId(prev, payload?.callId)) return prev;

        return {
          ...prev,
          incomingCall: null,
          outgoingCall: null,
          activeCall: null,
          isConnecting: false,
        };
      });
    };

    const handleCallCancelled = (payload?: CallEventPayload) => {
      setState((prev) => {
        if (!matchesCallId(prev, payload?.callId)) return prev;

        return {
          ...prev,
          incomingCall: null,
          outgoingCall: null,
          activeCall: null,
          isConnecting: false,
        };
      });
    };

    const handleCallEnded = (payload?: CallEventPayload) => {
      setState((prev) => {
        if (!matchesCallId(prev, payload?.callId)) return prev;

        return {
          ...prev,
          incomingCall: null,
          outgoingCall: null,
          activeCall: null,
          isConnecting: false,
        };
      });
    };

    const handleCallBusy = (payload?: CallEventPayload) => {
      setState((prev) => {
        if (!matchesCallId(prev, payload?.callId)) return prev;

        return {
          ...prev,
          outgoingCall: null,
          activeCall: null,
          isConnecting: false,
          error: payload?.message ?? "The user is currently busy.",
        };
      });
    };

    const handleCallError = (payload: { message?: string }) => {
      setState((prev) => ({
        ...prev,
        isConnecting: false,
        error: payload?.message ?? "Something went wrong with the call.",
      }));
    };

    const handleDisconnect = () => {
      clearPendingTimers();

      setState((prev) => {
        if (!prev.isConnecting && !prev.outgoingCall && !prev.incomingCall) {
          return prev;
        }

        return {
          ...prev,
          outgoingCall: null,
          incomingCall: null,
          isConnecting: false,
          error: prev.isConnecting
            ? "Connection lost while connecting the call."
            : prev.error,
        };
      });
    };

    socket.on("call:incoming", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("call:rejected", handleCallRejected);
    socket.on("call:cancelled", handleCallCancelled);
    socket.on("call:ended", handleCallEnded);
    socket.on("call:busy", handleCallBusy);
    socket.on("call:error", handleCallError);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("call:incoming", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call:rejected", handleCallRejected);
      socket.off("call:cancelled", handleCallCancelled);
      socket.off("call:ended", handleCallEnded);
      socket.off("call:busy", handleCallBusy);
      socket.off("call:error", handleCallError);
      socket.off("disconnect", handleDisconnect);
    };
  }, [socket, clearPendingTimers]);

  const initiateCall = useCallback(
    (conversationId: string, receiverId: string, type: CallType) => {
      if (!socket?.connected) {
        setState((prev) => ({
          ...prev,
          error: "Socket is not connected.",
        }));
        return;
      }

      const current = stateRef.current;
      if (
        current.isConnecting ||
        current.activeCall ||
        current.outgoingCall ||
        current.incomingCall
      ) {
        return;
      }

      const payload: InitiateCallPayload = {
        conversationId,
        targetUserId: receiverId,
        type,
      };

      setState((prev) => ({
        ...prev,
        isConnecting: true,
        error: null,
      }));

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        pendingTimersRef.current.delete(timer);

        setState((prev) => ({
          ...prev,
          isConnecting: false,
          error: "Call request timed out.",
        }));
      }, CALL_ACK_TIMEOUT_MS);

      pendingTimersRef.current.add(timer);

      socket.emit(
        "call:initiate",
        payload,
        (response: InitiateCallResponse) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          pendingTimersRef.current.delete(timer);

          if (!response?.success || !response.data) {
            setState((prev) => ({
              ...prev,
              isConnecting: false,
              error: response?.message || "Failed to initiate call.",
            }));
            return;
          }

          const call: Call = {
            id: response.data.id,
            conversationId: response.data.conversationId,
            callerId: response.data.callerId,
            receiverId: response.data.receiverId,

            caller: {
              id: response.data.caller.id,
              username: response.data.caller.username,
              profile: response.data.caller.profile
                ? {
                    displayName: response.data.caller.profile.displayName,
                    avatarUrl: response.data.caller.profile.avatarUrl,
                  }
                : null,
            },

            receiver: {
              id: response.data.receiver.id,
              username: response.data.receiver.username,
              profile: response.data.receiver.profile
                ? {
                    displayName: response.data.receiver.profile.displayName,
                    avatarUrl: response.data.receiver.profile.avatarUrl,
                  }
                : null,
            },

            type: response.data.type,
            status: response.data.status,
            createdAt: response.data.createdAt,
            answeredAt: response.data.answeredAt,
            endedAt: response.data.endedAt,
          };

          setState((prev) => ({
            ...prev,
            outgoingCall: call,
            isConnecting: false,
            error: null,
          }));
        },
      );
    },
    [socket],
  );

  const acceptCall = useCallback(
    (callId: string) => {
      if (!socket?.connected) {
        setState((prev) => ({
          ...prev,
          error: "Socket is not connected.",
        }));
        return;
      }

      if (stateRef.current.isConnecting) {
        return;
      }

      setState((prev) => ({
        ...prev,
        isConnecting: true,
        error: null,
      }));

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        pendingTimersRef.current.delete(timer);

        setState((prev) => ({
          ...prev,
          isConnecting: false,
          error: "Timed out while accepting the call.",
        }));
      }, CALL_ACK_TIMEOUT_MS);

      pendingTimersRef.current.add(timer);

      socket.emit(
        "call:accept",
        { callId },
        (response: { success: boolean; message?: string; data?: Call }) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          pendingTimersRef.current.delete(timer);

          if (!response?.success || !response.data) {
            setState((prev) => ({
              ...prev,
              isConnecting: false,
              error: response?.message || "Failed to accept call.",
            }));
            return;
          }

          setState((prev) => ({
            ...prev,
            activeCall: response.data!,
            incomingCall: null,
            outgoingCall: null,
            isConnecting: false,
            error: null,
          }));
        },
      );
    },
    [socket],
  );

  const rejectCall = useCallback(
    (callId: string) => {
      if (socket?.connected) {
        socket.emit("call:reject", { callId });
      }

      setState((prev) => ({
        ...prev,
        incomingCall: null,
        isConnecting: false,
      }));
    },
    [socket],
  );

  const cancelCall = useCallback(
    (callId: string) => {
      if (socket?.connected) {
        socket.emit("call:cancel", { callId });
      }

      setState((prev) => ({
        ...prev,
        outgoingCall: null,
        isConnecting: false,
      }));
    },
    [socket],
  );

  const endCall = useCallback(
    (callId: string) => {
      if (socket?.connected) {
        socket.emit("call:end", { callId });
      }

      setState((prev) => ({
        ...prev,
        activeCall: null,
        isConnecting: false,
      }));
    },
    [socket],
  );

  const sendOffer = useCallback(
    (payload: CallSignalPayload) => {
      if (!socket?.connected) {
        console.warn("[CALL] Cannot send offer: socket disconnected");
        return;
      }

      socket.emit("call:offer", payload);
    },
    [socket],
  );

  const sendAnswer = useCallback(
    (payload: CallSignalPayload) => {
      if (!socket?.connected) {
        console.warn("[CALL] Cannot send answer: socket disconnected");
        return;
      }

      socket.emit("call:answer", payload);
    },
    [socket],
  );

  const sendIceCandidate = useCallback(
    (payload: CallSignalPayload) => {
      if (!socket?.connected) {
        console.warn("[CALL] Cannot send ICE candidate: socket disconnected");
        return;
      }

      socket.emit("call:ice-candidate", payload);
    },
    [socket],
  );

  const setActiveCall = useCallback((call: Call | null) => {
    setState((prev) => ({
      ...prev,
      activeCall: call,
      incomingCall: null,
      outgoingCall: null,
      isConnecting: false,
    }));
  }, []);

  const setIncomingCall = useCallback(
    (incomingCall: IncomingCallPayload | null) => {
      setState((prev) => ({
        ...prev,
        incomingCall,
      }));
    },
    [],
  );

  const dismissIncomingCall = useCallback(() => {
    setState((prev) => ({
      ...prev,
      incomingCall: null,
      isConnecting: false,
    }));
  }, []);

  const clearCallError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  return {
    ...state,
    initiateCall,
    acceptCall,
    rejectCall,
    cancelCall,
    endCall,
    sendOffer,
    sendAnswer,
    sendIceCandidate,
    setActiveCall,
    setIncomingCall,
    dismissIncomingCall,
    clearCallError,
  };
}
