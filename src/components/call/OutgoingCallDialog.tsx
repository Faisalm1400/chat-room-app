import { Image, Modal, Pressable, Text, View } from "react-native";
import { Mic, Phone, PhoneOff, Video, Volume2, VolumeX } from "lucide-react-native";

interface OutgoingCallDialogProps {
  receiverName: string;
  receiverAvatar?: string | null;
  callType: "AUDIO" | "VIDEO";
  onCancel: () => void;
  isRingtoneMuted?: boolean;
  onToggleRingtoneMute?: () => void;
}

export function OutgoingCallDialog({
  receiverName,
  receiverAvatar,
  callType,
  onCancel,
  isRingtoneMuted = false,
  onToggleRingtoneMute,
}: OutgoingCallDialogProps) {
  const isVideo = callType === "VIDEO";

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/80 p-4">
        <View className="relative w-full max-w-sm items-center overflow-hidden rounded-3xl border border-white/15 bg-[#140d12] p-7">
          {/* Ringtone mute toggle */}
          {onToggleRingtoneMute && (
            <Pressable
              onPress={onToggleRingtoneMute}
              accessibilityLabel={
                isRingtoneMuted
                  ? "Unmute ringback tone"
                  : "Mute ringback tone"
              }
              className="absolute right-4 top-4 z-10 h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/10"
            >
              {isRingtoneMuted ? (
                <VolumeX size={16} color="#d4d4d8" />
              ) : (
                <Volume2 size={16} color="#d4d4d8" />
              )}
            </Pressable>
          )}

          {/* Call type pill */}
          <View className="flex-row items-center gap-1.5 rounded-full border border-[#E51937]/30 bg-[#E51937]/15 px-3.5 py-1">
            {isVideo ? (
              <Video size={14} color="#ff8da0" />
            ) : (
              <Phone size={14} color="#ff8da0" />
            )}
            <Text className="text-xs font-medium text-[#ff8da0]">
              Outgoing {isVideo ? "Video" : "Audio"} Call
            </Text>
          </View>

          {/* Avatar */}
          <View className="my-6 h-28 w-28 items-center justify-center rounded-full border border-[#E51937]/30">
            {receiverAvatar ? (
              <Image
                source={{ uri: receiverAvatar }}
                className="h-24 w-24 rounded-full border-2 border-[#E51937]/50"
                resizeMode="cover"
              />
            ) : (
              <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-[#E51937]/50 bg-[#E51937]">
                <Text className="text-3xl font-bold text-white">
                  {receiverName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
          </View>

          <Text
            numberOfLines={1}
            className="text-xl font-bold tracking-tight text-white"
          >
            {receiverName}
          </Text>

          <Text className="mt-1.5 text-sm text-zinc-400">Calling...</Text>

          {/* Controls */}
          <View className="mt-8 flex-row items-center justify-center gap-8">
            <View className="items-center gap-2">
              <View className="h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5">
                <Mic size={20} color="#e4e4e7" />
              </View>
              <Text className="text-xs text-zinc-400">Microphone</Text>
            </View>

            {isVideo && (
              <View className="items-center gap-2">
                <View className="h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5">
                  <Video size={20} color="#e4e4e7" />
                </View>
                <Text className="text-xs text-zinc-400">Camera</Text>
              </View>
            )}

            <Pressable
              onPress={onCancel}
              accessibilityLabel="End outgoing call"
              className="items-center gap-2"
            >
              <View className="h-12 w-12 items-center justify-center rounded-full bg-[#E51937]">
                <PhoneOff size={20} color="#ffffff" />
              </View>
              <Text className="text-xs font-medium text-zinc-400">End call</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
