import { useState } from "react";
import { usePathname } from "expo-router";

import { useCall } from "@/providers/CallProvider";
import { useAuth } from "@/providers/AuthProvider";
import { useCallRingtone } from "@/hooks/calls/useCallRingtone";
import type { RingtoneMode } from "@/lib/call-ringtone";
import { openCallInNewTab } from "@/lib/call-tab";

import { IncomingCallDialog } from "./IncomingCallDialog";
import { OutgoingCallDialog } from "./OutgoingCallDialog";
import { ActiveCall } from "./ActiveCall";

export function GlobalCallUI() {
  const pathname = usePathname();
  const isCallRoute = pathname?.startsWith("/call/") ?? false;
  const { user } = useAuth();
  const [mutedCallKey, setMutedCallKey] = useState<string | null>(null);

  const {
    incomingCall,
    outgoingCall,
    activeCall,
    acceptCall,
    rejectCall,
    cancelCall,
    endCall,
    dismissIncomingCall,
    localStream,
    remoteStream,
    mediaError,
    connectionState,
    iceConnectionState,
    isMicEnabled,
    isCameraEnabled,
    cameraFacingMode,
    isScreenSharing,
    toggleMicrophone,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    hasNativeRemoteVideo,
    hasNativeRemoteStream,
    registerNativeBridge,
    handleNativeOfferOut,
    handleNativeAnswerOut,
    handleNativeIceOut,
    handleNativeStateChange,
  } = useCall();

  const ringtoneMode: RingtoneMode | null =
    isCallRoute || activeCall
      ? null
      : outgoingCall
        ? "outgoing"
        : incomingCall
          ? "incoming"
          : null;

  const currentCallKey =
    isCallRoute || activeCall
      ? null
      : outgoingCall
        ? `out:${outgoingCall.id}`
        : incomingCall
          ? `in:${incomingCall.callId}`
          : null;

  const isRingtoneMuted =
    currentCallKey !== null && mutedCallKey === currentCallKey;

  useCallRingtone(ringtoneMode, isRingtoneMuted);

  const toggleRingtoneMute = () => {
    if (!currentCallKey) return;
    setMutedCallKey((prev) =>
      prev === currentCallKey ? null : currentCallKey,
    );
  };

  const handleAcceptIncomingCall = () => {
    if (!incomingCall) return;

    const opened = openCallInNewTab({
      role: "receiver",
      callId: incomingCall.callId,
      incomingCall,
      createdAt: Date.now(),
    });

    if (opened) {
      dismissIncomingCall();
    } else {
      acceptCall(incomingCall.callId);
    }
  };

  // Determine the other participant.
  const participant = activeCall
    ? activeCall.callerId === user?.id
      ? activeCall.receiver
      : activeCall.caller
    : null;

  const participantName =
    participant?.profile?.displayName ||
    participant?.username ||
    "Participant";

  const participantAvatar = participant?.profile?.avatarUrl ?? null;

  const localUserName = user?.profile?.displayName || user?.username || "You";
  const localUserAvatar = user?.profile?.avatarUrl ?? null;

  if (activeCall) {
    return (
      <ActiveCall
        call={activeCall}
        participantName={participantName}
        participantAvatar={participantAvatar}
        localUserName={localUserName}
        localUserAvatar={localUserAvatar}
        localStream={localStream}
        remoteStream={remoteStream}
        connectionState={connectionState}
        iceConnectionState={iceConnectionState}
        isMicEnabled={isMicEnabled}
        isCameraEnabled={isCameraEnabled}
        cameraFacingMode={cameraFacingMode}
        isScreenSharing={isScreenSharing}
        mediaError={mediaError}
        onToggleMicrophone={toggleMicrophone}
        onToggleCamera={toggleCamera}
        onSwitchCamera={switchCamera}
        onToggleScreenShare={toggleScreenShare}
        onEndCall={() => endCall(activeCall.id)}
        hasNativeRemoteVideo={hasNativeRemoteVideo}
        hasNativeRemoteStream={hasNativeRemoteStream}
        onRegisterNativeBridge={registerNativeBridge}
        onNativeOffer={handleNativeOfferOut}
        onNativeAnswer={handleNativeAnswerOut}
        onNativeIceCandidate={handleNativeIceOut}
        onNativeStateChange={handleNativeStateChange}
      />
    );
  }

  // On /call/[callId], suppress ringing dialogs while the tab auto-connects.
  if (isCallRoute) {
    return null;
  }

  if (outgoingCall) {
    return (
      <OutgoingCallDialog
        receiverName={
          outgoingCall.receiver.profile?.displayName ||
          outgoingCall.receiver.username
        }
        receiverAvatar={outgoingCall.receiver.profile?.avatarUrl ?? null}
        callType={outgoingCall.type}
        onCancel={() => cancelCall(outgoingCall.id)}
        isRingtoneMuted={isRingtoneMuted}
        onToggleRingtoneMute={toggleRingtoneMute}
      />
    );
  }

  if (incomingCall) {
    return (
      <IncomingCallDialog
        callerName={
          incomingCall.caller.profile?.displayName ||
          incomingCall.caller.username
        }
        callerAvatar={incomingCall.caller.profile?.avatarUrl ?? null}
        callType={incomingCall.type}
        onAccept={handleAcceptIncomingCall}
        onReject={() => rejectCall(incomingCall.callId)}
        isRingtoneMuted={isRingtoneMuted}
        onToggleRingtoneMute={toggleRingtoneMute}
      />
    );
  }

  return null;
}
