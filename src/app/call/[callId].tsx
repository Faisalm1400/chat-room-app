import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { PhoneOff, X } from "lucide-react-native";

import { ChatLogo } from "@/components/auth/OtChatLogo";
import {
  clearCallTabHandoff,
  loadCallTabHandoff,
  type CallTabHandoff,
} from "@/lib/call-tab";
import { useAuth } from "@/providers/AuthProvider";
import { useCall } from "@/providers/CallProvider";
import { useSocket } from "@/providers/SocketProvider";

export default function CallTabPage() {
  const params = useLocalSearchParams<{ callId?: string | string[] }>();
  const router = useRouter();
  const callId = Array.isArray(params.callId)
    ? params.callId[0] ?? ""
    : params.callId ?? "";

  const { user, loading: authLoading } = useAuth();
  const { connected } = useSocket();
  const {
    activeCall,
    error,
    acceptCall,
    endCall,
    setActiveCall,
    setIncomingCall,
  } = useCall();

  const [handoff] = useState<CallTabHandoff | null>(() =>
    callId ? loadCallTabHandoff(callId) : null,
  );
  const [hasEnded, setHasEnded] = useState(false);

  const startedRef = useRef(false);
  const wasActiveRef = useRef(false);

  // Redirect unauthenticated visitors
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Kick off the call session once Socket.IO is connected
  useEffect(() => {
    if (
      !callId ||
      !handoff ||
      authLoading ||
      !user ||
      !connected ||
      startedRef.current
    ) {
      return;
    }

    startedRef.current = true;

    if (handoff.role === "receiver") {
      setIncomingCall(handoff.incomingCall);
      acceptCall(handoff.callId);
    } else {
      setActiveCall(handoff.call);
    }
  }, [
    callId,
    handoff,
    authLoading,
    user,
    connected,
    acceptCall,
    setActiveCall,
    setIncomingCall,
  ]);

  // Track active -> ended transition and clear handoff storage
  useEffect(() => {
    if (activeCall?.id === callId) {
      wasActiveRef.current = true;
      clearCallTabHandoff(callId);
      return;
    }

    if (wasActiveRef.current && !activeCall) {
      const timer = setTimeout(() => {
        setHasEnded(true);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [activeCall, callId]);

  // End the call cleanly if the user closes the web tab mid-call
  useEffect(() => {
    if (
      Platform.OS !== "web" ||
      !activeCall?.id ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return;
    }

    const currentCallId = activeCall.id;
    const handleBeforeUnload = () => {
      endCall(currentCallId);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [activeCall?.id, endCall]);

  // While activeCall is live, GlobalCallUI renders the full-screen ActiveCall
  if (activeCall) {
    return null;
  }

  const participantName =
    handoff?.role === "receiver"
      ? handoff.incomingCall.caller.profile?.displayName ||
        handoff.incomingCall.caller.username
      : handoff?.role === "caller"
        ? handoff.call.receiver.profile?.displayName ||
          handoff.call.receiver.username
        : "Participant";

  const handleClose = () => {
    if (
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      typeof window.close === "function"
    ) {
      window.close();
      return;
    }
    router.replace("/chat");
  };

  if (hasEnded || !handoff || error) {
    return (
      <SafeAreaView className="relative flex-1 items-center justify-center bg-[#060407] px-6">
        <View className="absolute left-6 top-12">
          <ChatLogo size="sm" isDark />
        </View>

        <View className="w-full max-w-sm items-center rounded-3xl border border-white/15 bg-[#140d12] p-8">
          <View className="mb-5 h-16 w-16 items-center justify-center rounded-full border border-[#E51937]/40 bg-[#E51937]/15">
            <PhoneOff size={28} color="#ff6b81" />
          </View>

          <Text className="text-center text-xl font-bold tracking-tight text-white">
            {hasEnded
              ? "Call Ended"
              : error
                ? "Could Not Connect Call"
                : "Call Session Expired"}
          </Text>

          <Text className="mt-2 text-center text-sm text-zinc-400">
            {error
              ? error
              : hasEnded
                ? `Your call with ${participantName} has ended.`
                : "This call link is no longer active. Return to OT Chat to start or answer a call."}
          </Text>

          <View className="mt-7 flex-row items-center justify-center gap-3">
            <Pressable
              onPress={handleClose}
              className="flex-row items-center gap-1.5 rounded-xl bg-[#E51937] px-4 py-2.5"
            >
              <X size={16} color="#ffffff" />
              <Text className="text-sm font-semibold text-white">
                {Platform.OS === "web" ? "Close Tab" : "Close"}
              </Text>
            </Pressable>

            <Link href="/chat" asChild>
              <Pressable className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5">
                <Text className="text-sm font-medium text-zinc-200">
                  Back to Chat
                </Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="relative flex-1 items-center justify-center bg-[#060407] px-6">
      <View className="absolute left-6 top-12">
        <ChatLogo size="sm" isDark />
      </View>

      <View className="items-center gap-4">
        <View className="h-16 w-16 items-center justify-center rounded-full border border-[#E51937]/40 bg-[#E51937]/15">
          <ActivityIndicator size="large" color="#ff6b81" />
        </View>

        <Text className="text-center text-xl font-semibold text-white">
          Connecting to {participantName}...
        </Text>

        <Text className="text-center text-xs text-zinc-400">
          {connected
            ? "Establishing secure WebRTC connection..."
            : "Connecting to OT Chat signaling server..."}
        </Text>
      </View>
    </SafeAreaView>
  );
}
