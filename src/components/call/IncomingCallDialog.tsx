import { Image, Modal, Pressable, Text, View } from "react-native";
import { Phone, PhoneOff, Video, Volume2, VolumeX } from "lucide-react-native";

interface IncomingCallDialogProps {
  callerName: string;
  callerAvatar?: string | null;
  callType: "AUDIO" | "VIDEO";
  onAccept: () => void;
  onReject: () => void;
  isRingtoneMuted?: boolean;
  onToggleRingtoneMute?: () => void;
}

export function IncomingCallDialog({
  callerName,
  callerAvatar,
  callType,
  onAccept,
  onReject,
  isRingtoneMuted = false,
  onToggleRingtoneMute,
}: IncomingCallDialogProps) {
  const isVideo = callType === "VIDEO";

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onReject}>
      <View className="flex-1 items-center justify-center bg-black/80 p-4">
        <View className="relative w-full max-w-sm items-center overflow-hidden rounded-3xl border border-white/15 bg-[#140d12] p-7">
          {/* Ringtone mute toggle */}
          {onToggleRingtoneMute && (
            <Pressable
              onPress={onToggleRingtoneMute}
              accessibilityLabel={
                isRingtoneMuted ? "Unmute ringtone" : "Mute ringtone"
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
              Incoming {isVideo ? "Video" : "Audio"} Call
            </Text>
          </View>

          {/* Avatar */}
          <View className="my-6 h-28 w-28 items-center justify-center rounded-full border border-[#E51937]/35">
            {callerAvatar ? (
              <Image
                source={{ uri: callerAvatar }}
                className="h-24 w-24 rounded-full border-2 border-[#E51937]/50"
                resizeMode="cover"
              />
            ) : (
              <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-[#E51937]/50 bg-[#E51937]">
                <Text className="text-3xl font-bold text-white">
                  {callerName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
          </View>

          <Text
            numberOfLines={1}
            className="text-xl font-bold tracking-tight text-white"
          >
            {callerName}
          </Text>

          <Text className="mt-1.5 text-sm text-zinc-400">Ringing...</Text>

          {/* Actions */}
          <View className="mt-8 flex-row items-center justify-center gap-10">
            <Pressable
              onPress={onReject}
              accessibilityLabel="Reject call"
              className="items-center gap-2"
            >
              <View className="h-14 w-14 items-center justify-center rounded-full bg-[#E51937]">
                <PhoneOff size={22} color="#ffffff" />
              </View>
              <Text className="text-xs font-medium text-zinc-400">Decline</Text>
            </Pressable>

            <Pressable
              onPress={onAccept}
              accessibilityLabel="Accept call"
              className="items-center gap-2"
            >
              <View className="h-14 w-14 items-center justify-center rounded-full bg-emerald-600">
                {isVideo ? (
                  <Video size={22} color="#ffffff" />
                ) : (
                  <Phone size={22} color="#ffffff" />
                )}
              </View>
              <Text className="text-xs font-medium text-zinc-400">Accept</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
