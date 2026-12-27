import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import {
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  SquarePen,
  X,
} from "lucide-react-native";

import { ConversationList } from "@/components/chat/ConversationList";
import { NewConversationDialog } from "@/components/chat/NewConversationDialog";
import { useConversations } from "@/hooks/useConversations";
import type { Conversation } from "@/types/conversation";
import { FriendRequestNotification } from "./FriendRequestNotification";

type ChatFilter = "ALL" | "UNREAD" | "DIRECT" | "GROUP";

const FILTER_LABELS: Record<ChatFilter, string> = {
  ALL: "All Chats",
  UNREAD: "Unread",
  DIRECT: "Direct",
  GROUP: "Groups",
};

interface ConversationSidebarProps {
  selectedConversationId: string | null;
  onSelect: (conversation: Conversation) => void;
  currentUserId: string;
  onCreateConversation: (
    userId: string,
    addConversation: (conversation: Conversation) => void,
  ) => Promise<void>;
}

export function ConversationSidebar({
  selectedConversationId,
  onSelect,
  currentUserId,
  onCreateConversation,
}: ConversationSidebarProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("ALL");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  const {
    conversations,
    loading,
    error,
    reload,
    markConversationAsRead,
    addConversation,
  } = useConversations(selectedConversationId);

  const handleCreate = async (userId: string) => {
    try {
      setCreating(true);
      await onCreateConversation(userId, addConversation);
      setDialogOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();

    return conversations.filter((conversation) => {
      if (filter === "UNREAD" && (conversation.unreadCount ?? 0) === 0) {
        return false;
      }
      if (filter === "DIRECT" && conversation.type !== "DIRECT") {
        return false;
      }
      if (filter === "GROUP" && conversation.type !== "GROUP") {
        return false;
      }

      if (!query) {
        return true;
      }

      const otherMember =
        conversation.type === "DIRECT"
          ? conversation.members?.find(
              (member) => member.userId !== currentUserId,
            )
          : undefined;

      const title =
        conversation.name ??
        otherMember?.user?.profile?.displayName ??
        otherMember?.user?.username ??
        "";

      const username = otherMember?.user?.username ?? "";
      const lastContent = conversation.lastMessage?.content ?? "";

      return (
        title.toLowerCase().includes(query) ||
        username.toLowerCase().includes(query) ||
        lastContent.toLowerCase().includes(query)
      );
    });
  }, [conversations, filter, search, currentUserId]);

  const cycleFilter = () => {
    const order: ChatFilter[] = ["ALL", "UNREAD", "DIRECT", "GROUP"];
    const nextIndex = (order.indexOf(filter) + 1) % order.length;
    setFilter(order[nextIndex]);
  };

  return (
    <>
      <View
        className={`${
          isDesktop ? "w-80 border-r border-white/10" : "flex-1"
        } bg-[#0c090c]`}
      >
        {/* Search & New conversation */}
        <View className="flex-row items-center gap-2.5 px-3.5 pb-2.5 pt-4">
          <View className="flex-1 flex-row items-center rounded-xl border border-white/10 bg-white/5 px-3">
            <Search size={16} color="#a1a1aa" />
            <TextInput
              placeholder="Search conversations..."
              placeholderTextColor="#71717a"
              value={search}
              onChangeText={setSearch}
              className="ml-2 h-10 flex-1 text-sm text-white"
            />
            {search ? (
              <Pressable
                onPress={() => setSearch("")}
                accessibilityLabel="Clear search"
                className="p-1"
              >
                <X size={14} color="#a1a1aa" />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setDialogOpen(true)}
            accessibilityLabel="New conversation"
            className="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E51937]"
          >
            <SquarePen size={18} color="#ffffff" />
          </Pressable>
        </View>

        {/* Filter bar */}
        <View className="border-b border-white/10 px-4 py-2">
          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={() => setFilterMenuOpen((open) => !open)}
              className="flex-row items-center gap-1.5"
            >
              <Text className="text-xs font-semibold text-zinc-200">
                {FILTER_LABELS[filter]}
              </Text>
              {filterMenuOpen ? (
                <ChevronUp size={14} color="#a1a1aa" />
              ) : (
                <ChevronDown size={14} color="#a1a1aa" />
              )}
            </Pressable>

            <Pressable
              onPress={cycleFilter}
              accessibilityLabel="Cycle conversation filter"
              className="rounded-lg p-1.5"
            >
              <SlidersHorizontal size={16} color="#a1a1aa" />
            </Pressable>
          </View>

          {filterMenuOpen && (
            <View className="mt-2 gap-1 rounded-xl border border-white/10 bg-[#161015] p-1">
              {(Object.keys(FILTER_LABELS) as ChatFilter[]).map((key) => (
                <Pressable
                  key={key}
                  onPress={() => {
                    setFilter(key);
                    setFilterMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 ${
                    filter === key ? "bg-[#E51937]/20" : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      filter === key
                        ? "font-medium text-white"
                        : "text-zinc-300"
                    }`}
                  >
                    {FILTER_LABELS[key]}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Friend Requests notification bar */}
        <FriendRequestNotification />

        {/* Conversation List */}
        <View className="flex-1">
          <ConversationList
            conversations={filteredConversations}
            loading={loading}
            error={error}
            selectedConversationId={selectedConversationId}
            onSelect={onSelect}
            markConversationAsRead={markConversationAsRead}
            onRetry={reload}
            emptyMessage={
              search.trim() || filter !== "ALL"
                ? "No matching conversations."
                : "No conversations yet."
            }
          />
        </View>
      </View>

      <NewConversationDialog
        open={dialogOpen}
        currentUserId={currentUserId}
        loading={creating}
        onClose={() => setDialogOpen(false)}
        onCreate={handleCreate}
      />
    </>
  );
}
