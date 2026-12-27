import { FlatList, Pressable, Text, View } from "react-native";
import { RefreshCw } from "lucide-react-native";

import { ConversationItem } from "./ConversationItem";
import type { Conversation } from "@/types/conversation";

interface ConversationListProps {
  conversations: Conversation[];
  loading: boolean;
  error: string | null;
  selectedConversationId: string | null;
  onSelect: (conversation: Conversation) => void;
  markConversationAsRead: (conversationId: string) => void;
  onRetry?: () => void;
  emptyMessage?: string;
}

export function ConversationList({
  conversations,
  loading,
  error,
  selectedConversationId,
  onSelect,
  markConversationAsRead,
  onRetry,
  emptyMessage = "No conversations yet.",
}: ConversationListProps) {
  const handleSelect = (conversation: Conversation) => {
    markConversationAsRead(conversation.id);
    onSelect(conversation);
  };

  if (loading) {
    return (
      <View className="gap-2 p-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <View
            key={index}
            className="flex-row items-center gap-3 rounded-xl px-2 py-2.5"
          >
            <View className="h-11 w-11 shrink-0 rounded-full bg-white/10" />
            <View className="flex-1 gap-2">
              <View className="h-3.5 w-2/3 rounded bg-white/10" />
              <View className="h-3 w-4/5 rounded bg-white/5" />
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (error) {
    return (
      <View className="m-4 items-center rounded-xl border border-[#E51937]/30 bg-[#E51937]/10 p-4">
        <Text className="text-center text-xs text-[#ff8da0]">{error}</Text>
        {onRetry && (
          <Pressable
            onPress={onRetry}
            className="mt-3 flex-row items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5"
          >
            <RefreshCw size={14} color="#ffffff" />
            <Text className="text-xs font-medium text-white">Retry</Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (conversations.length === 0) {
    return (
      <View className="px-4 py-10">
        <Text className="text-center text-xs text-zinc-500">
          {emptyMessage}
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={conversations}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <ConversationItem
          conversation={item}
          selected={selectedConversationId === item.id}
          onClick={() => handleSelect(item)}
        />
      )}
    />
  );
}
