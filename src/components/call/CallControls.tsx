import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  MoreHorizontal,
  PhoneOff,
  Scan,
  ScreenShareOff,
  SwitchCamera,
  Video,
  VideoOff,
} from "lucide-react-native";

interface CallControlsProps {
  isVideoCall: boolean;
  isMuted: boolean;
  isCameraOff: boolean;
  cameraFacingMode?: "user" | "environment";
  isScreenSharing: boolean;
  isFullscreen: boolean;
  videoFit: "contain" | "cover";
  connectionState: RTCPeerConnectionState;
  iceConnectionState: RTCIceConnectionState;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
  onToggleFullscreen: () => void;
  onToggleVideoFit: () => void;
  onMinimize?: () => void;
  onEndCall: () => void;
}

export function CallControls({
  isVideoCall,
  isMuted,
  isCameraOff,
  cameraFacingMode = "user",
  isScreenSharing,
  isFullscreen,
  videoFit,
  connectionState,
  iceConnectionState,
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onToggleFullscreen,
  onToggleVideoFit,
  onMinimize,
  onEndCall,
}: CallControlsProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const canSwitchCamera = isVideoCall && !isCameraOff && !isScreenSharing;
  const isWeb = Platform.OS === "web";

  return (
    <View className="relative items-center justify-center">
      {moreOpen && (
        <View className="mb-3 w-56 rounded-2xl border border-white/15 bg-[#160f14] p-2">
          {isVideoCall && (
            <>
              <Pressable
                onPress={() => {
                  onSwitchCamera();
                  setMoreOpen(false);
                }}
                disabled={!canSwitchCamera}
                className={`flex-row items-center gap-2.5 rounded-xl px-3 py-2.5 ${
                  !canSwitchCamera ? "opacity-40" : ""
                }`}
              >
                <SwitchCamera size={16} color="#a1a1aa" />
                <Text className="text-xs font-medium text-zinc-200">
                  Camera: {cameraFacingMode === "user" ? "Front" : "Back"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  onToggleVideoFit();
                  setMoreOpen(false);
                }}
                className="flex-row items-center gap-2.5 rounded-xl px-3 py-2.5"
              >
                <Scan size={16} color="#a1a1aa" />
                <Text className="text-xs font-medium text-zinc-200">
                  Video fit: {videoFit === "contain" ? "Fit" : "Fill"}
                </Text>
              </Pressable>
            </>
          )}

          {onMinimize && (
            <Pressable
              onPress={() => {
                onMinimize();
                setMoreOpen(false);
              }}
              className="flex-row items-center gap-2.5 rounded-xl px-3 py-2.5"
            >
              <Minimize2 size={16} color="#a1a1aa" />
              <Text className="text-xs font-medium text-zinc-200">
                Minimize call
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => {
              onToggleFullscreen();
              setMoreOpen(false);
            }}
            className="flex-row items-center gap-2.5 rounded-xl px-3 py-2.5"
          >
            {isFullscreen ? (
              <Minimize2 size={16} color="#a1a1aa" />
            ) : (
              <Maximize2 size={16} color="#a1a1aa" />
            )}
            <Text className="text-xs font-medium text-zinc-200">
              {isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            </Text>
          </Pressable>

          <View className="mt-1 border-t border-white/10 px-3 py-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] text-zinc-400">Peer state</Text>
              <Text className="text-[11px] font-medium capitalize text-zinc-200">
                {connectionState}
              </Text>
            </View>
            <View className="mt-1 flex-row items-center justify-between">
              <Text className="text-[11px] text-zinc-400">ICE state</Text>
              <Text className="text-[11px] font-medium capitalize text-zinc-200">
                {iceConnectionState}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Floating Control Pill */}
      <View className="flex-row items-center gap-2.5 rounded-full border border-white/15 bg-[#140d12]/90 px-3.5 py-2.5">
        {/* 1. Microphone toggle */}
        <Pressable
          onPress={onToggleMute}
          accessibilityLabel={isMuted ? "Unmute microphone" : "Mute microphone"}
          className={`h-11 w-11 items-center justify-center rounded-full border ${
            isMuted
              ? "border-[#E51937]/50 bg-[#E51937]/20"
              : "border-white/10 bg-white/10"
          }`}
        >
          {isMuted ? (
            <MicOff size={20} color="#ff6b81" />
          ) : (
            <Mic size={20} color="#ffffff" />
          )}
        </Pressable>

        {/* 2. Camera toggle */}
        <Pressable
          onPress={onToggleCamera}
          disabled={!isVideoCall || isScreenSharing}
          accessibilityLabel={isCameraOff ? "Turn camera on" : "Turn camera off"}
          className={`h-11 w-11 items-center justify-center rounded-full border ${
            !isVideoCall || isScreenSharing ? "opacity-40" : ""
          } ${
            isCameraOff && isVideoCall
              ? "border-[#E51937]/50 bg-[#E51937]/20"
              : "border-white/10 bg-white/10"
          }`}
        >
          {isCameraOff ? (
            <VideoOff size={20} color={isVideoCall ? "#ff6b81" : "#ffffff"} />
          ) : (
            <Video size={20} color="#ffffff" />
          )}
        </Pressable>

        {/* 3. Switch front/back camera */}
        {isVideoCall && (
          <Pressable
            onPress={onSwitchCamera}
            disabled={!canSwitchCamera}
            accessibilityLabel={
              cameraFacingMode === "user"
                ? "Switch to back camera"
                : "Switch to front camera"
            }
            className={`h-11 w-11 items-center justify-center rounded-full border ${
              !canSwitchCamera ? "opacity-40" : ""
            } ${
              cameraFacingMode === "environment"
                ? "border-white/25 bg-white/20"
                : "border-white/10 bg-white/10"
            }`}
          >
            <SwitchCamera size={20} color="#ffffff" />
          </Pressable>
        )}

        {/* 4. Screen sharing (web only) */}
        {isWeb && (
          <Pressable
            onPress={onToggleScreenShare}
            disabled={!isVideoCall}
            accessibilityLabel={
              isScreenSharing ? "Stop sharing screen" : "Share screen"
            }
            className={`h-11 w-11 items-center justify-center rounded-full border ${
              !isVideoCall ? "opacity-40" : ""
            } ${
              isScreenSharing
                ? "border-[#E51937]/60 bg-[#E51937]/25"
                : "border-white/10 bg-white/10"
            }`}
          >
            {isScreenSharing ? (
              <ScreenShareOff size={20} color="#ff8da0" />
            ) : (
              <MonitorUp size={20} color="#ffffff" />
            )}
          </Pressable>
        )}

        {/* 5. More options */}
        <Pressable
          onPress={() => setMoreOpen((open) => !open)}
          accessibilityLabel="More options"
          className={`h-11 w-11 items-center justify-center rounded-full border ${
            moreOpen
              ? "border-white/25 bg-white/20"
              : "border-white/10 bg-white/10"
          }`}
        >
          <MoreHorizontal size={20} color="#ffffff" />
        </Pressable>

        {/* 6. End call */}
        <Pressable
          onPress={onEndCall}
          accessibilityLabel="End call"
          className="h-11 w-11 items-center justify-center rounded-full bg-[#E51937]"
        >
          <PhoneOff size={20} color="#ffffff" />
        </Pressable>
      </View>
    </View>
  );
}
