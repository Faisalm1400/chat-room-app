import { Image, Pressable, Text, View } from "react-native";
import { Users } from "lucide-react-native";

import { getMessagePreviewText } from "@/lib/media";
import { useAuth } from "@/providers/AuthProvider";
import type { Conversation } from "@/types/conversation";

interface ConversationItemProps {
  conversation: Conversation;
  selected?: boolean;
  onClick: () => void;
}

function formatConversationTime(isoDate?: string): string {
  if (!isoDate) return "";

  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  const diffDays = Math.round(
    (startOfToday.getTime() - startOfTarget.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays === 0) {
    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  if (diffDays === 1) {
    return "Yesterday";
  }

  if (diffDays > 1 && diffDays < 7) {
    return `${diffDays}d`;
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

export function ConversationItem({
  conversation,
  selected = false,
  onClick,
}: ConversationItemProps) {
  const { user } = useAuth();

  const otherMember =
    conversation.type === "DIRECT"
      ? conversation.members?.find((member) => member.userId !== user?.id)
      : undefined;

  const title =
    conversation.name ??
    otherMember?.user?.profile?.displayName ??
    otherMember?.user?.username ??
    "Conversation";

  const avatarUrl =
    conversation.avatarUrl ?? otherMember?.user?.profile?.avatarUrl ?? null;

  const unreadCount = conversation.unreadCount ?? 0;
  const hasUnread = unreadCount > 0;
  const lastMessage = conversation.lastMessage;
  const isOwnMessage = lastMessage?.senderId === user?.id;
  const timestamp = formatConversationTime(
    lastMessage?.createdAt ?? conversation.updatedAt,
  );

  const formattedContent = lastMessage
    ? getMessagePreviewText(lastMessage.content)
    : "";

  const previewText = lastMessage
    ? isOwnMessage
      ? `You: ${formattedContent}`
      : formattedContent
    : "No messages yet";

  return (
    <Pressable
      onPress={onClick}
      className={`relative w-full flex-row items-center gap-3 border-b border-white/5 px-4 py-3 ${
        selected ? "bg-[#E51937]/15" : "bg-transparent"
      }`}
    >
      {selected && (
        <View className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full bg-[#E51937]" />
      )}

      {/* Avatar */}
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          className="h-11 w-11 shrink-0 rounded-full border border-white/10"
          resizeMode="cover"
        />
      ) : conversation.type === "GROUP" ? (
        <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/10">
          <Users size={20} color="#e4e4e7" />
        </View>
      ) : (
        <View className="h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#26141b]">
          <Text className="text-sm font-semibold text-white">
            {title.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}

      {/* Conversation info */}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            numberOfLines={1}
            className={`flex-1 text-sm ${
              hasUnread || selected
                ? "font-semibold text-white"
                : "font-medium text-zinc-200"
            }`}
          >
            {title}
          </Text>

          {timestamp ? (
            <Text
              className={`shrink-0 text-[11px] ${
                hasUnread ? "font-medium text-zinc-200" : "text-zinc-500"
              }`}
            >
              {timestamp}
            </Text>
          ) : null}
        </View>

        <View className="mt-0.5 flex-row items-center justify-between gap-2">
          <Text
            numberOfLines={1}
            className={`flex-1 text-xs ${
              hasUnread ? "font-medium text-zinc-200" : "text-zinc-400"
            }`}
          >
            {previewText}
          </Text>

          {hasUnread && (
            <View className="h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#E51937] px-1.5">
              <Text className="text-[11px] font-semibold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
