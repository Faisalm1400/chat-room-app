import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { Mail, Radio, ShieldCheck, User as UserIcon } from "lucide-react-native";

import type { User } from "@/types/auth";
import { useSocket } from "@/providers/SocketProvider";

interface ProfilePanelProps {
  user: User;
  onLogout: () => void;
}

export function ProfilePanel({ user, onLogout }: ProfilePanelProps) {
  const { socket, connected } = useSocket();

  const displayName = user.profile?.displayName || user.username;
  const avatarUrl = user.profile?.avatarUrl;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <ScrollView className="flex-1 bg-[#080508]" contentContainerClassName="p-6">
      <View className="mx-auto w-full max-w-2xl gap-6">
        <View>
          <Text className="text-2xl font-bold tracking-tight text-white">
            Profile
          </Text>
          <Text className="mt-1 text-sm text-zinc-400">
            Your authenticated Chat Room account details and connection status.
          </Text>
        </View>

        {/* Profile Card */}
        <View className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <View className="flex-row items-center gap-4">
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                className="h-20 w-20 rounded-full border border-white/15"
                resizeMode="cover"
              />
            ) : (
              <View className="h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#E51937]">
                <Text className="text-2xl font-bold text-white">{initial}</Text>
              </View>
            )}

            <View className="min-w-0 flex-1">
              <Text
                numberOfLines={1}
                className="text-xl font-semibold text-white"
              >
                {displayName}
              </Text>
              <Text numberOfLines={1} className="text-sm text-zinc-400">
                @{user.username}
              </Text>

              {user.profile?.bio ? (
                <Text className="mt-2 text-sm text-zinc-300">
                  {user.profile.bio}
                </Text>
              ) : null}
            </View>
          </View>

          <View className="mt-6 gap-3 border-t border-white/10 pt-6">
            <View className="flex-row items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <Mail size={16} color="#E51937" />
              <View className="min-w-0 flex-1">
                <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Email
                </Text>
                <Text numberOfLines={1} className="text-sm text-zinc-200">
                  {user.email}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <UserIcon size={16} color="#E51937" />
              <View className="min-w-0 flex-1">
                <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Username
                </Text>
                <Text numberOfLines={1} className="text-sm text-zinc-200">
                  @{user.username}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <Radio size={16} color={connected ? "#34d399" : "#fbbf24"} />
              <View className="min-w-0 flex-1">
                <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Realtime Socket
                </Text>
                <Text numberOfLines={1} className="text-sm text-zinc-200">
                  {connected ? "Connected" : "Disconnected"}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <ShieldCheck size={16} color="#a1a1aa" />
              <View className="min-w-0 flex-1">
                <Text className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Socket ID
                </Text>
                <Text numberOfLines={1} className="text-sm text-zinc-300">
                  {socket?.id ?? "None"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View className="flex-row justify-end">
          <Pressable
            onPress={onLogout}
            className="rounded-xl border border-[#E51937]/40 bg-[#E51937]/15 px-5 py-2.5"
          >
            <Text className="text-sm font-medium text-[#ff8da0]">Sign Out</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}
