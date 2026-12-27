import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Image,
  PanResponder,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from "lucide-react-native";

import { ChatLogo } from "@/components/auth/OtChatLogo";
import type { Call } from "@/types/call.types";
import { CallControls } from "./CallControls";
import { VideoStream } from "./VideoStream";
import {
  NativeWebRTCCallView,
  type NativeWebRTCBridge,
  type NativeWebRTCStateUpdate,
} from "./NativeWebRTCCallView";

interface ActiveCallProps {
  call: Call;
  participantName: string;
  participantAvatar?: string | null;
  localUserName: string;
  localUserAvatar?: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  connectionState: RTCPeerConnectionState;
  iceConnectionState: RTCIceConnectionState;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  cameraFacingMode?: "user" | "environment";
  isScreenSharing: boolean;
  mediaError: string | null;
  onToggleMicrophone: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
  onEndCall: () => void;
  hasNativeRemoteVideo?: boolean;
  hasNativeRemoteStream?: boolean;
  onRegisterNativeBridge?: (bridge: NativeWebRTCBridge | null) => void;
  onNativeOffer?: (offer: RTCSessionDescriptionInit) => void;
  onNativeAnswer?: (answer: RTCSessionDescriptionInit) => void;
  onNativeIceCandidate?: (candidate: RTCIceCandidateInit) => void;
  onNativeStateChange?: (update: NativeWebRTCStateUpdate) => void;
}

const MINI_VIDEO_WIDTH = 140;
const MINI_VIDEO_HEIGHT = 198;
const MINI_AUDIO_WIDTH = 256;
const MINI_AUDIO_HEIGHT = 68;
const EDGE_MARGIN = 12;

function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  return hours > 0 ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
}

function getConnectionBadge(
  connectionState: RTCPeerConnectionState,
  iceConnectionState: RTCIceConnectionState,
  hasRemoteStream: boolean,
): { label: string; dotClass: string } {
  if (connectionState === "failed" || iceConnectionState === "failed") {
    return { label: "Connection Failed", dotClass: "bg-[#E51937]" };
  }

  if (
    connectionState === "disconnected" ||
    iceConnectionState === "disconnected"
  ) {
    return { label: "Reconnecting...", dotClass: "bg-amber-400" };
  }

  if (connectionState === "closed" || iceConnectionState === "closed") {
    return { label: "Call Ended", dotClass: "bg-zinc-500" };
  }

  if (
    connectionState === "connected" ||
    iceConnectionState === "connected" ||
    iceConnectionState === "completed" ||
    hasRemoteStream
  ) {
    return { label: "On Call", dotClass: "bg-emerald-500" };
  }

  return { label: "Connecting...", dotClass: "bg-amber-400" };
}

export function ActiveCall({
  call,
  participantName,
  participantAvatar,
  localUserName,
  localUserAvatar,
  localStream,
  remoteStream,
  connectionState,
  iceConnectionState,
  isMicEnabled,
  isCameraEnabled,
  cameraFacingMode = "user",
  isScreenSharing,
  mediaError,
  onToggleMicrophone,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onEndCall,
  hasNativeRemoteVideo = false,
  hasNativeRemoteStream = false,
  onRegisterNativeBridge,
  onNativeOffer,
  onNativeAnswer,
  onNativeIceCandidate,
  onNativeStateChange,
}: ActiveCallProps) {
  const isNative = Platform.OS !== "web";
  const isVideoCall = call.type === "VIDEO";
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const miniWidth = isVideoCall ? MINI_VIDEO_WIDTH : MINI_AUDIO_WIDTH;
  const miniHeight = isVideoCall ? MINI_VIDEO_HEIGHT : MINI_AUDIO_HEIGHT;

  const [isMinimized, setIsMinimized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoFit, setVideoFit] = useState<"contain" | "cover">("contain");
  const [showChrome, setShowChrome] = useState(true);
  const [showPreview, setShowPreview] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remoteTrackTick, setRemoteTrackTick] = useState(0);

  // Draggable floating overlay position (clamped within safe screen bounds)
  const initialMiniX = Math.max(
    EDGE_MARGIN,
    screenWidth - miniWidth - EDGE_MARGIN,
  );
  const initialMiniY = Math.max(EDGE_MARGIN, insets.top + 68);

  const [pan] = useState(
    () => new Animated.ValueXY({ x: initialMiniX, y: initialMiniY }),
  );

  useEffect(() => {
    const minX = EDGE_MARGIN;
    const maxX = Math.max(minX, screenWidth - miniWidth - EDGE_MARGIN);
    const minY = Math.max(EDGE_MARGIN, insets.top + EDGE_MARGIN);
    const maxY = Math.max(
      minY,
      screenHeight - insets.bottom - miniHeight - 76,
    );

    pan.stopAnimation((value) => {
      const clampedX = Math.min(Math.max(value.x, minX), maxX);
      const clampedY = Math.min(Math.max(value.y, minY), maxY);
      pan.setValue({ x: clampedX, y: clampedY });
    });
  }, [
    screenWidth,
    screenHeight,
    miniWidth,
    miniHeight,
    insets.top,
    insets.bottom,
    pan,
  ]);

  const panResponder = useMemo(() => {
    const minX = EDGE_MARGIN;
    const maxX = Math.max(minX, screenWidth - miniWidth - EDGE_MARGIN);
    const minY = Math.max(EDGE_MARGIN, insets.top + EDGE_MARGIN);
    const maxY = Math.max(
      minY,
      screenHeight - insets.bottom - miniHeight - 76,
    );

    const settleToNearestEdge = () => {
      pan.flattenOffset();
      pan.stopAnimation((value) => {
        const snappedX =
          value.x + miniWidth / 2 < screenWidth / 2 ? minX : maxX;
        const clampedY = Math.min(Math.max(value.y, minY), maxY);

        Animated.spring(pan, {
          toValue: { x: snappedX, y: clampedY },
          useNativeDriver: false,
          friction: 7,
          tension: 65,
        }).start();
      });
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        isMinimized &&
        (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6),
      onPanResponderGrant: () => {
        pan.stopAnimation();
        pan.extractOffset();
      },
      onPanResponderMove: (_, gesture) => {
        pan.setValue({ x: gesture.dx, y: gesture.dy });
      },
      onPanResponderRelease: settleToNearestEdge,
      onPanResponderTerminate: settleToNearestEdge,
    });
  }, [
    pan,
    isMinimized,
    screenWidth,
    screenHeight,
    miniWidth,
    miniHeight,
    insets.top,
    insets.bottom,
  ]);

  // Android hardware back button minimizes expanded call instead of hanging up
  useEffect(() => {
    if (Platform.OS !== "android" || isMinimized) return;

    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setIsMinimized(true);
      return true;
    });

    return () => {
      sub.remove();
    };
  }, [isMinimized]);

  // Live call duration timer
  useEffect(() => {
    const startMs = call.answeredAt
      ? Date.parse(call.answeredAt) || Date.now()
      : Date.now();

    const interval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [call.id, call.answeredAt]);

  // Synchronize browser Fullscreen API state (web only)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;

    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      setIsFullscreen((prev) => !prev);
      return;
    }

    try {
      if (!document.fullscreenElement) {
        await document.documentElement?.requestFullscreen?.();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn("[CALL] Fullscreen toggle failed:", error);
    }
  }, []);

  const handleMinimize = useCallback(() => {
    if (
      Platform.OS === "web" &&
      typeof document !== "undefined" &&
      document.fullscreenElement
    ) {
      void document.exitFullscreen().catch(() => {});
    }
    setIsMinimized(true);
  }, []);

  // Track remote video track mute/unmute/ended changes (web)
  useEffect(() => {
    if (isNative || !remoteStream) return;

    const handleTrackChange = () => {
      setRemoteTrackTick((tick) => tick + 1);
    };

    const videoTracks = remoteStream.getVideoTracks();
    videoTracks.forEach((track) => {
      track.addEventListener?.("mute", handleTrackChange);
      track.addEventListener?.("unmute", handleTrackChange);
      track.addEventListener?.("ended", handleTrackChange);
    });

    remoteStream.addEventListener?.("addtrack", handleTrackChange);
    remoteStream.addEventListener?.("removetrack", handleTrackChange);

    return () => {
      videoTracks.forEach((track) => {
        track.removeEventListener?.("mute", handleTrackChange);
        track.removeEventListener?.("unmute", handleTrackChange);
        track.removeEventListener?.("ended", handleTrackChange);
      });
      remoteStream.removeEventListener?.("addtrack", handleTrackChange);
      remoteStream.removeEventListener?.("removetrack", handleTrackChange);
    };
  }, [isNative, remoteStream]);

  const hasWebRemoteVideo = useMemo(() => {
    void remoteTrackTick;
    if (isNative || !isVideoCall || !remoteStream) return false;

    const videoTracks = remoteStream.getVideoTracks();
    return videoTracks.some(
      (track) => track.readyState === "live" && track.enabled && !track.muted,
    );
  }, [isNative, isVideoCall, remoteStream, remoteTrackTick]);

  const hasRemoteVideo = isNative ? hasNativeRemoteVideo : hasWebRemoteVideo;
  const effectiveHasRemoteStream = isNative
    ? hasNativeRemoteStream
    : Boolean(remoteStream);

  // Keep remote audio playing on web when remote video element is not mounted
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const audio = remoteAudioRef.current;
    if (!audio) return;

    if (!remoteStream || hasWebRemoteVideo) {
      audio.srcObject = null;
      return;
    }

    audio.srcObject = remoteStream;
    void audio.play().catch((error) => {
      console.warn("[CALL] Remote audio playback failed:", error);
    });

    return () => {
      audio.srcObject = null;
    };
  }, [remoteStream, hasWebRemoteVideo]);

  const handleEndCall = useCallback(() => {
    if (
      Platform.OS === "web" &&
      typeof document !== "undefined" &&
      document.fullscreenElement
    ) {
      void document.exitFullscreen().catch(() => {});
    }
    onEndCall();
  }, [onEndCall]);

  const statusBadge = getConnectionBadge(
    connectionState,
    iceConnectionState,
    effectiveHasRemoteStream,
  );
  const formattedDuration = formatDuration(elapsedSeconds);
  const showLocalVideo = Boolean(
    !isNative &&
      localStream &&
      ((isVideoCall && isCameraEnabled) || isScreenSharing),
  );

  const containerStyle = isMinimized
    ? {
        position: "absolute" as const,
        left: pan.x,
        top: pan.y,
        width: miniWidth,
        height: miniHeight,
        zIndex: 1000,
        elevation: 24,
        borderRadius: 18,
        overflow: "hidden" as const,
        backgroundColor: "#140d12",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.2)",
        shadowColor: "#000000",
        shadowOpacity: 0.6,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      }
    : {
        position: "absolute" as const,
        top: 0,
        left: 0,
        width: screenWidth,
        height: screenHeight,
        zIndex: 1000,
        elevation: 1000,
        backgroundColor: "#060407",
      };

  const nativeEngineStyle =
    isMinimized && !isVideoCall
      ? {
          position: "absolute" as const,
          width: 1,
          height: 1,
          opacity: 0.01,
        }
      : {
          position: "absolute" as const,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
        };

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={containerStyle}
    >
      {/* Hidden audio fallback on web (stays mounted while minimized) */}
      {Platform.OS === "web" &&
        React.createElement("audio", {
          ref: remoteAudioRef,
          autoPlay: true,
          playsInline: true,
          style: { display: "none" },
        })}

      {/* Persistent Media Surface (NEVER unmounts between full-screen and floating overlay) */}
      <View
        className="relative flex-1 overflow-hidden bg-[#080509]"
        style={
          !isMinimized
            ? { paddingTop: insets.top, paddingBottom: insets.bottom }
            : undefined
        }
      >
        {/* Native WebRTC WebView Engine (runs live in both full-screen and minimized overlay) */}
        {isNative &&
        onRegisterNativeBridge &&
        onNativeOffer &&
        onNativeAnswer &&
        onNativeIceCandidate &&
        onNativeStateChange ? (
          <View
            pointerEvents={isMinimized ? "none" : "auto"}
            style={nativeEngineStyle}
          >
            <NativeWebRTCCallView
              callId={call.id}
              callType={call.type}
              videoFit={videoFit}
              showPreview={showPreview}
              showChrome={showChrome}
              topInset={insets.top}
              isMinimized={isMinimized}
              onRegisterBridge={onRegisterNativeBridge}
              onOffer={onNativeOffer}
              onAnswer={onNativeAnswer}
              onIceCandidate={onNativeIceCandidate}
              onStateChange={onNativeStateChange}
              onBackgroundTap={() => {
                if (!isMinimized) {
                  setShowChrome((prev) => !prev);
                }
              }}
            />
          </View>
        ) : null}

        {/* Web VideoStream (stays mounted when minimized for floating video overlap) */}
        {!isNative && hasRemoteVideo && remoteStream ? (
          <Pressable
            onPress={() => {
              if (isMinimized) {
                setIsMinimized(false);
              } else {
                setShowChrome((prev) => !prev);
              }
            }}
            className="absolute inset-0"
          >
            <VideoStream
              stream={remoteStream}
              fit={isMinimized ? "cover" : videoFit}
              className="h-full w-full"
            />
          </Pressable>
        ) : null}

        {/* ===================== MINIMIZED FLOATING OVERLAY UI ===================== */}
        {isMinimized ? (
          isVideoCall ? (
            <Pressable
              onPress={() => setIsMinimized(false)}
              accessibilityLabel="Expand video call"
              className="absolute inset-0 z-20 justify-between"
            >
              {/* Avatar fallback when remote video isn't active */}
              {!hasRemoteVideo && (
                <View className="absolute inset-0 items-center justify-center bg-[#120b10] px-2">
                  {participantAvatar ? (
                    <Image
                      source={{ uri: participantAvatar }}
                      className="h-14 w-14 rounded-full border border-[#E51937]/50"
                      resizeMode="cover"
                    />
                  ) : (
                    <View className="h-14 w-14 items-center justify-center rounded-full border border-[#E51937]/50 bg-[#E51937]">
                      <Text className="text-xl font-bold text-white">
                        {participantName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <Text
                    numberOfLines={1}
                    className="mt-2 text-xs font-semibold text-white"
                  >
                    {participantName}
                  </Text>
                </View>
              )}

              {/* Top mini overlay strip */}
              <View className="flex-row items-center justify-between bg-black/55 px-2 py-1.5">
                <View className="flex-row items-center gap-1.5">
                  <View
                    className={`h-2 w-2 rounded-full ${statusBadge.dotClass}`}
                  />
                  <Text className="text-[10px] font-semibold text-white">
                    {formattedDuration}
                  </Text>
                </View>

                <Pressable
                  onPress={() => setIsMinimized(false)}
                  hitSlop={8}
                  accessibilityLabel="Expand call"
                  className="h-6 w-6 items-center justify-center rounded-full bg-black/50"
                >
                  <Maximize2 size={12} color="#ffffff" />
                </Pressable>
              </View>

              {/* Bottom quick actions */}
              <View className="flex-row items-center justify-center gap-3 bg-black/55 px-2 py-2">
                <Pressable
                  onPress={onToggleMicrophone}
                  hitSlop={6}
                  accessibilityLabel={
                    isMicEnabled ? "Mute microphone" : "Unmute microphone"
                  }
                  className={`h-8 w-8 items-center justify-center rounded-full ${
                    !isMicEnabled ? "bg-[#E51937]/80" : "bg-white/20"
                  }`}
                >
                  {isMicEnabled ? (
                    <Mic size={14} color="#ffffff" />
                  ) : (
                    <MicOff size={14} color="#ffffff" />
                  )}
                </Pressable>

                <Pressable
                  onPress={handleEndCall}
                  hitSlop={6}
                  accessibilityLabel="End call"
                  className="h-8 w-8 items-center justify-center rounded-full bg-[#E51937]"
                >
                  <PhoneOff size={14} color="#ffffff" />
                </Pressable>
              </View>
            </Pressable>
          ) : (
            /* Minimized Audio Call Floating Pill */
            <Pressable
              onPress={() => setIsMinimized(false)}
              accessibilityLabel="Expand audio call"
              className="z-20 flex-1 flex-row items-center justify-between bg-[#140d12] px-3 py-2"
            >
              <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                <View className="relative">
                  {participantAvatar ? (
                    <Image
                      source={{ uri: participantAvatar }}
                      className="h-10 w-10 rounded-full border border-[#E51937]/50"
                      resizeMode="cover"
                    />
                  ) : (
                    <View className="h-10 w-10 items-center justify-center rounded-full bg-[#E51937]">
                      <Text className="text-sm font-bold text-white">
                        {participantName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <View
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#140d12] ${statusBadge.dotClass}`}
                  />
                </View>

                <View className="min-w-0 flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-xs font-semibold text-white"
                  >
                    {participantName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-[11px] text-emerald-400"
                  >
                    {formattedDuration} • {statusBadge.label}
                  </Text>
                </View>
              </View>

              <View className="ml-2 flex-row items-center gap-1.5">
                <Pressable
                  onPress={onToggleMicrophone}
                  hitSlop={6}
                  accessibilityLabel={
                    isMicEnabled ? "Mute microphone" : "Unmute microphone"
                  }
                  className={`h-8 w-8 items-center justify-center rounded-full ${
                    !isMicEnabled ? "bg-[#E51937]/30" : "bg-white/10"
                  }`}
                >
                  {isMicEnabled ? (
                    <Mic size={14} color="#ffffff" />
                  ) : (
                    <MicOff size={14} color="#ff6b81" />
                  )}
                </Pressable>

                <Pressable
                  onPress={handleEndCall}
                  hitSlop={6}
                  accessibilityLabel="End call"
                  className="h-8 w-8 items-center justify-center rounded-full bg-[#E51937]"
                >
                  <PhoneOff size={14} color="#ffffff" />
                </Pressable>
              </View>
            </Pressable>
          )
        ) : (
          /* ===================== EXPANDED FULL-SCREEN CALL UI ===================== */
          <>
            {/* Avatar Fallback Overlay (when audio-only or remote camera is off) */}
            {!hasRemoteVideo && (
              <Pressable
                onPress={() => setShowChrome((prev) => !prev)}
                pointerEvents="box-none"
                className="absolute inset-0 z-10 items-center justify-center px-6"
              >
                <View className="h-32 w-32 items-center justify-center rounded-full border border-[#E51937]/30">
                  {participantAvatar ? (
                    <Image
                      source={{ uri: participantAvatar }}
                      className="h-28 w-28 rounded-full border-2 border-[#E51937]/45"
                      resizeMode="cover"
                    />
                  ) : (
                    <View className="h-28 w-28 items-center justify-center rounded-full border-2 border-[#E51937]/45 bg-[#E51937]">
                      <Text className="text-4xl font-bold text-white">
                        {participantName.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>

                <Text className="mt-6 text-2xl font-bold tracking-tight text-white">
                  {participantName}
                </Text>

                <View className="mt-2 flex-row items-center gap-2">
                  <View
                    className={`h-2 w-2 rounded-full ${statusBadge.dotClass}`}
                  />
                  <Text className="text-sm text-zinc-400">
                    {!effectiveHasRemoteStream
                      ? statusBadge.label
                      : isVideoCall
                        ? "Camera is off"
                        : "Audio call connected"}
                  </Text>
                </View>
              </Pressable>
            )}

            {/* Top Bar Overlay */}
            {showChrome && (
              <View
                className="absolute inset-x-0 z-20 flex-row items-center justify-between gap-2 bg-black/70 px-4 py-3"
                style={{ top: insets.top }}
              >
                <View className="flex-row items-center gap-2">
                  <Pressable
                    onPress={handleMinimize}
                    accessibilityLabel="Minimize call to floating overlay"
                    className="h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/50"
                  >
                    <ChevronDown size={18} color="#e4e4e7" />
                  </Pressable>
                  <ChatLogo size="sm" isDark />
                </View>

                <View className="flex-row items-center gap-2.5 rounded-full border border-white/10 bg-black/50 px-3 py-1.5">
                  <View className="relative">
                    {participantAvatar ? (
                      <Image
                        source={{ uri: participantAvatar }}
                        className="h-8 w-8 rounded-full border border-white/15"
                        resizeMode="cover"
                      />
                    ) : (
                      <View className="h-8 w-8 items-center justify-center rounded-full bg-[#E51937]">
                        <Text className="text-xs font-bold text-white">
                          {participantName.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#0b070a] ${statusBadge.dotClass}`}
                    />
                  </View>

                  <View>
                    <Text
                      numberOfLines={1}
                      className="max-w-[110px] text-xs font-semibold text-white"
                    >
                      {participantName}
                    </Text>
                    <Text className="text-[11px] text-zinc-300">
                      {statusBadge.label} • {formattedDuration}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => void handleToggleFullscreen()}
                  accessibilityLabel={
                    isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                  className="h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/50"
                >
                  {isFullscreen ? (
                    <Minimize2 size={16} color="#e4e4e7" />
                  ) : (
                    <Maximize2 size={16} color="#e4e4e7" />
                  )}
                </Pressable>
              </View>
            )}

            {/* Upper-Right Local PiP Preview */}
            {!isNative ? (
              showPreview ? (
                <View
                  className="absolute right-4 z-20 h-36 w-28 overflow-hidden rounded-2xl border border-white/15 bg-[#120b10]"
                  style={{ top: insets.top + (showChrome ? 80 : 16) }}
                >
                  {showLocalVideo && localStream ? (
                    <VideoStream
                      stream={localStream}
                      muted
                      mirror={!isScreenSharing && cameraFacingMode === "user"}
                      fit="cover"
                    />
                  ) : (
                    <View className="h-full w-full items-center justify-center gap-2 bg-[#160f14] p-2">
                      {localUserAvatar ? (
                        <Image
                          source={{ uri: localUserAvatar }}
                          className="h-12 w-12 rounded-full border border-white/15"
                          resizeMode="cover"
                        />
                      ) : (
                        <View className="h-12 w-12 items-center justify-center rounded-full bg-[#E51937]">
                          <Text className="text-base font-bold text-white">
                            {localUserName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View className="flex-row items-center gap-1">
                        <VideoOff size={12} color="#a1a1aa" />
                        <Text className="text-[10px] text-zinc-400">
                          Camera off
                        </Text>
                      </View>
                    </View>
                  )}

                  <Pressable
                    onPress={() => setShowPreview(false)}
                    accessibilityLabel="Hide local video preview"
                    className="absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/70"
                  >
                    <ChevronRight size={14} color="#e4e4e7" />
                  </Pressable>

                  {isScreenSharing && (
                    <View className="absolute left-1.5 top-1.5 flex-row items-center gap-1 rounded-md bg-[#E51937] px-1.5 py-0.5">
                      <MonitorUp size={10} color="#ffffff" />
                      <Text className="text-[9px] font-medium text-white">
                        Sharing
                      </Text>
                    </View>
                  )}

                  {!isMicEnabled && (
                    <View className="absolute bottom-1.5 right-1.5 h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/70">
                      <MicOff size={12} color="#ff6b81" />
                    </View>
                  )}
                </View>
              ) : (
                showChrome && (
                  <Pressable
                    onPress={() => setShowPreview(true)}
                    accessibilityLabel="Show local video preview"
                    className="absolute right-0 z-20 flex-row items-center gap-1 rounded-l-xl border border-r-0 border-white/15 bg-[#120b10] px-2.5 py-2"
                    style={{ top: insets.top + 80 }}
                  >
                    <ChevronLeft size={16} color="#ff6b81" />
                    <Text className="text-xs font-medium text-zinc-200">
                      Preview
                    </Text>
                  </Pressable>
                )
              )
            ) : (
              isVideoCall &&
              showChrome && (
                <Pressable
                  onPress={() => setShowPreview((prev) => !prev)}
                  accessibilityLabel={
                    showPreview
                      ? "Hide local video preview"
                      : "Show local video preview"
                  }
                  className="absolute right-4 z-20 h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/70"
                  style={{ top: insets.top + 80 }}
                >
                  {showPreview ? (
                    <ChevronRight size={14} color="#e4e4e7" />
                  ) : (
                    <ChevronLeft size={14} color="#ff6b81" />
                  )}
                </Pressable>
              )
            )}

            {/* Media / Connection Error Banner */}
            {mediaError && (
              <View
                className="absolute left-4 right-4 z-20 items-center"
                style={{ bottom: insets.bottom + 128 }}
              >
                <View className="max-w-md rounded-2xl border border-[#E51937]/40 bg-[#1a0b10] px-4 py-2.5">
                  <Text className="text-center text-xs font-medium text-[#ff8da0]">
                    {mediaError}
                  </Text>
                </View>
              </View>
            )}

            {/* Call Type Pill + Bottom Floating Control Bar */}
            {showChrome && (
              <View
                className="absolute inset-x-0 z-20 items-center gap-3 bg-black/60 px-4 pt-4"
                style={{
                  bottom: 0,
                  paddingBottom: Math.max(insets.bottom + 16, 24),
                }}
              >
                <View className="flex-row items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-1.5">
                  {isScreenSharing ? (
                    <>
                      <MonitorUp size={14} color="#ff6b81" />
                      <Text className="text-xs text-zinc-200">
                        You are sharing your screen
                      </Text>
                    </>
                  ) : isVideoCall ? (
                    <>
                      <Video size={14} color="#d4d4d8" />
                      <Text className="text-xs text-zinc-200">
                        You are on a video call
                      </Text>
                    </>
                  ) : (
                    <>
                      <Phone size={14} color="#d4d4d8" />
                      <Text className="text-xs text-zinc-200">
                        You are on an audio call
                      </Text>
                    </>
                  )}
                </View>

                <CallControls
                  isVideoCall={isVideoCall}
                  isMuted={!isMicEnabled}
                  isCameraOff={!isCameraEnabled}
                  cameraFacingMode={cameraFacingMode}
                  isScreenSharing={isScreenSharing}
                  isFullscreen={isFullscreen}
                  videoFit={videoFit}
                  connectionState={connectionState}
                  iceConnectionState={iceConnectionState}
                  onToggleMute={onToggleMicrophone}
                  onToggleCamera={onToggleCamera}
                  onSwitchCamera={onSwitchCamera}
                  onToggleScreenShare={onToggleScreenShare}
                  onToggleFullscreen={() => void handleToggleFullscreen()}
                  onToggleVideoFit={() =>
                    setVideoFit((prev) =>
                      prev === "contain" ? "cover" : "contain",
                    )
                  }
                  onMinimize={handleMinimize}
                  onEndCall={handleEndCall}
                />
              </View>
            )}
          </>
        )}
      </View>
    </Animated.View>
  );
}
