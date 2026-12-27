import { useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import { ChevronDown, LogOut, User as UserIcon } from "lucide-react-native";

import { SocketStatus } from "@/components/chat/SocketStatus";
import type { User } from "@/types/auth";

interface ChatHeaderProps {
  user: User;
  onLogout: () => void;
}

export function ChatHeader({ user, onLogout }: ChatHeaderProps) {
  const [open, setOpen] = useState(false);

  const displayName = user.profile?.displayName ?? user.username;
  const avatarUrl = user.profile?.avatarUrl;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <View className="relative h-16 flex-row items-center justify-between border-b border-white/10 bg-[#0e0a0e] px-4">
      {/* Logo */}
      <View className="flex-row items-center gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-[#E51937]">
          <Text className="text-sm font-semibold text-white">CR</Text>
        </View>

        <View>
          <Text className="text-base font-semibold text-white">Chat Room</Text>
          <Text className="text-xs text-zinc-400">Messaging</Text>
        </View>
      </View>

      {/* Right side */}
      <View className="flex-row items-center gap-3">
        <SocketStatus />

        <Pressable
          onPress={() => setOpen((value) => !value)}
          className="flex-row items-center gap-2 rounded-md px-2 py-1.5"
        >
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              className="h-9 w-9 rounded-full"
              resizeMode="cover"
            />
          ) : (
            <View className="h-9 w-9 items-center justify-center rounded-full bg-[#E51937]">
              <Text className="text-sm font-medium text-white">{initial}</Text>
            </View>
          )}

          <View>
            <Text
              numberOfLines={1}
              className="max-w-32 text-sm font-medium text-white"
            >
              {displayName}
            </Text>
            <Text numberOfLines={1} className="max-w-32 text-xs text-zinc-400">
              @{user.username}
            </Text>
          </View>

          <ChevronDown size={16} color="#a1a1aa" />
        </Pressable>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          onPress={() => setOpen(false)}
          className="flex-1 items-end justify-start bg-black/50 pr-4 pt-16"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-64 rounded-xl border border-white/10 bg-[#161015] p-1.5"
          >
            {/* User information */}
            <View className="flex-row items-center gap-3 border-b border-white/10 px-3 py-3">
              {avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  className="h-10 w-10 rounded-full"
                  resizeMode="cover"
                />
              ) : (
                <View className="h-10 w-10 items-center justify-center rounded-full bg-[#E51937]">
                  <Text className="text-sm font-medium text-white">
                    {initial}
                  </Text>
                </View>
              )}

              <View className="min-w-0 flex-1">
                <Text
                  numberOfLines={1}
                  className="text-sm font-medium text-white"
                >
                  {displayName}
                </Text>
                <Text numberOfLines={1} className="text-xs text-zinc-400">
                  @{user.username}
                </Text>
                <Text numberOfLines={1} className="text-xs text-zinc-400">
                  {user.email}
                </Text>
              </View>
            </View>

            {/* Profile */}
            <Pressable
              onPress={() => setOpen(false)}
              className="flex-row items-center gap-3 rounded-lg px-3 py-2.5"
            >
              <UserIcon size={16} color="#e4e4e7" />
              <Text className="text-sm text-zinc-200">Profile</Text>
            </Pressable>

            {/* Logout */}
            <Pressable
              onPress={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex-row items-center gap-3 rounded-lg px-3 py-2.5"
            >
              <LogOut size={16} color="#ff6b81" />
              <Text className="text-sm text-[#ff6b81]">Logout</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
