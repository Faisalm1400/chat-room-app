import { Platform } from "react-native";

import type { Call, IncomingCallPayload } from "@/types/call.types";

const HANDOFF_PREFIX = "ot-chat-call-handoff:";
const HANDOFF_TTL_MS = 2 * 60 * 1000; // 2 minutes

export type CallTabHandoff =
  | {
      role: "receiver";
      callId: string;
      incomingCall: IncomingCallPayload;
      createdAt: number;
    }
  | {
      role: "caller";
      callId: string;
      call: Call;
      createdAt: number;
    };

const memoryHandoffs = new Map<string, CallTabHandoff>();

function getStorageKey(callId: string): string {
  return `${HANDOFF_PREFIX}${callId}`;
}

function hasWebStorage(): boolean {
  return (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined"
  );
}

export function saveCallTabHandoff(handoff: CallTabHandoff): void {
  memoryHandoffs.set(handoff.callId, handoff);
  if (!hasWebStorage()) return;
  try {
    window.localStorage.setItem(
      getStorageKey(handoff.callId),
      JSON.stringify(handoff),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCallTabHandoff(callId: string): CallTabHandoff | null {
  const fromMemory = memoryHandoffs.get(callId);
  if (fromMemory) {
    if (Date.now() - fromMemory.createdAt > HANDOFF_TTL_MS) {
      memoryHandoffs.delete(callId);
      return null;
    }
    return fromMemory;
  }

  if (!hasWebStorage()) return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(callId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as CallTabHandoff;
    if (!parsed || typeof parsed.createdAt !== "number") {
      return null;
    }

    if (Date.now() - parsed.createdAt > HANDOFF_TTL_MS) {
      window.localStorage.removeItem(getStorageKey(callId));
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function clearCallTabHandoff(callId: string): void {
  memoryHandoffs.delete(callId);
  if (!hasWebStorage()) return;
  try {
    window.localStorage.removeItem(getStorageKey(callId));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Persists call handoff metadata and attempts to open `/call/[callId]` in a
 * new browser tab on web. On native mobile platforms (iOS/Android), returns
 * `false` so callers use the built-in in-app full-screen ActiveCall overlay.
 */
export function openCallInNewTab(handoff: CallTabHandoff): boolean {
  if (
    Platform.OS !== "web" ||
    typeof window === "undefined" ||
    typeof window.open !== "function"
  ) {
    return false;
  }

  saveCallTabHandoff(handoff);

  const url = `/call/${encodeURIComponent(handoff.callId)}`;
  const popup = window.open(url, "_blank");

  if (!popup) {
    clearCallTabHandoff(handoff.callId);
    return false;
  }

  try {
    popup.focus();
  } catch {
    // Ignore focus restrictions
  }

  return true;
}
