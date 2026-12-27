import { useEffect, useMemo, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import axios from "axios";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  MoreVertical,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react-native";

import { useFriendRequests } from "@/hooks/useFriendRequests";
import { getConversations } from "@/lib/conversations-api";
import { cancelFriendRequest, sendFriendRequest } from "@/lib/friends-api";
import { searchUsers } from "@/lib/users-api";
import type { User } from "@/types/auth";
import type { Conversation } from "@/types/conversation";

interface FriendsPanelProps {
  currentUserId: string;
  onStartConversation: (userId: string) => Promise<void>;
}

interface FriendSummary {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  lastActivityAt: string;
  conversationId: string;
}

type LeftFilter = "ALL" | "RECENT" | "SENT";
type SortMode = "RECENT" | "NAME";

function formatRelativeActivity(isoDate?: string): string {
  if (!isoDate) return "";

  const time = new Date(isoDate).getTime();
  if (Number.isNaN(time)) return "";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSeconds < 60) return "Active just now";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Active ${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Active ${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Active 1 day ago";
  if (diffDays < 7) return `Active ${diffDays} days ago`;

  return new Date(isoDate).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function extractFriendsFromConversations(
  conversations: Conversation[],
  currentUserId: string,
): FriendSummary[] {
  const byUserId = new Map<string, FriendSummary>();

  for (const conv of conversations) {
    if (conv.type !== "DIRECT" || !conv.members) continue;

    const other = conv.members.find((m) => m.userId !== currentUserId);
    if (!other) continue;

    const displayName =
      other.user?.profile?.displayName ||
      other.user?.username ||
      conv.name ||
      "Friend";

    const username = other.user?.username || "";
    const avatarUrl = other.user?.profile?.avatarUrl ?? conv.avatarUrl ?? null;
    const lastActivityAt = conv.lastMessage?.createdAt ?? conv.updatedAt;

    const existing = byUserId.get(other.userId);
    if (
      !existing ||
      new Date(lastActivityAt).getTime() >
        new Date(existing.lastActivityAt).getTime()
    ) {
      byUserId.set(other.userId, {
        userId: other.userId,
        displayName,
        username,
        avatarUrl,
        lastActivityAt,
        conversationId: conv.id,
      });
    }
  }

  return Array.from(byUserId.values());
}

export function FriendsPanel({
  currentUserId,
  onStartConversation,
}: FriendsPanelProps) {
  const { width } = useWindowDimensions();
  const isLarge = width >= 1024;

  const {
    requests,
    sentRequests,
    loading: requestsLoading,
    error: requestsError,
    acceptRequest,
    cancelRequest,
  } = useFriendRequests();

  // Real friends derived from existing direct conversations
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [loadedAt, setLoadedAt] = useState<number>(() => Date.now());
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [friendsError, setFriendsError] = useState<string | null>(null);

  // Left panel search & filter
  const [friendSearch, setFriendSearch] = useState("");
  const [leftFilter, setLeftFilter] = useState<LeftFilter>("ALL");
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);

  // Right panel controls
  const [showAllRequests, setShowAllRequests] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("RECENT");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  // Action states
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [startingChatId, setStartingChatId] = useState<string | null>(null);

  // Add Friend modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFriends() {
      try {
        setFriendsLoading(true);
        setFriendsError(null);
        const response = await getConversations();
        if (cancelled) return;
        setFriends(
          extractFriendsFromConversations(response.data, currentUserId),
        );
        setLoadedAt(Date.now());
      } catch (err) {
        if (cancelled) return;
        setFriendsError(
          err instanceof Error ? err.message : "Failed to load friends",
        );
      } finally {
        if (!cancelled) {
          setFriendsLoading(false);
        }
      }
    }

    void loadFriends();
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // Search users in Add Friend modal
  useEffect(() => {
    if (!addModalOpen) return;

    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        setSearching(true);
        setSearchError(null);
        const result = await searchUsers(trimmed, 1, 20);
        if (controller.signal.aborted) return;
        setSearchResults(result.users.filter((u) => u.id !== currentUserId));
      } catch (err) {
        if (controller.signal.aborted) return;
        setSearchResults([]);
        setSearchError(
          err instanceof Error ? err.message : "Failed to search users",
        );
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [searchQuery, addModalOpen, currentUserId]);

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    return friends.filter((friend) => {
      if (leftFilter === "RECENT") {
        const ts = new Date(friend.lastActivityAt).getTime();
        if (Number.isNaN(ts) || loadedAt - ts > sevenDaysMs) return false;
      }

      if (!q) return true;

      return (
        friend.displayName.toLowerCase().includes(q) ||
        friend.username.toLowerCase().includes(q)
      );
    });
  }, [friends, friendSearch, leftFilter, loadedAt]);

  const sortedFriends = useMemo(() => {
    const copy = [...friends];
    if (sortMode === "NAME") {
      copy.sort((a, b) => a.displayName.localeCompare(b.displayName));
    } else {
      copy.sort(
        (a, b) =>
          new Date(b.lastActivityAt).getTime() -
          new Date(a.lastActivityAt).getTime(),
      );
    }
    return copy;
  }, [friends, sortMode]);

  const recentCount = useMemo(() => {
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return friends.filter((f) => {
      const ts = new Date(f.lastActivityAt).getTime();
      return !Number.isNaN(ts) && loadedAt - ts <= sevenDaysMs;
    }).length;
  }, [friends, loadedAt]);

  const handleOpenChat = async (userId: string) => {
    try {
      setStartingChatId(userId);
      await onStartConversation(userId);
    } finally {
      setStartingChatId(null);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    try {
      setProcessingId(requestId);
      await acceptRequest(requestId);
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelOrReject = async (requestId: string) => {
    try {
      setProcessingId(requestId);
      await cancelRequest(requestId);
    } finally {
      setProcessingId(null);
    }
  };

  const handleSendFriendRequest = async (userId: string) => {
    try {
      setProcessingId(userId);
      setSearchError(null);
      const response = await sendFriendRequest(userId);
      setSearchResults((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                friendshipStatus: "PENDING_SENT",
                friendshipId: response.data.id,
              }
            : u,
        ),
      );
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message
        : err instanceof Error
          ? err.message
          : undefined;
      setSearchError(msg ?? "Failed to send friend request");
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelSearchRequest = async (user: User) => {
    if (!user.friendshipId) return;
    try {
      setProcessingId(user.id);
      setSearchError(null);
      await cancelFriendRequest(user.friendshipId);
      setSearchResults((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, friendshipStatus: "NONE", friendshipId: undefined }
            : u,
        ),
      );
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.message
        : err instanceof Error
          ? err.message
          : undefined;
      setSearchError(msg ?? "Failed to cancel friend request");
    } finally {
      setProcessingId(null);
    }
  };

  const closeAddModal = () => {
    setAddModalOpen(false);
    setSearchQuery("");
    setSearchResults([]);
    setSearchError(null);
  };

  const visibleIncomingRequests = showAllRequests
    ? requests
    : requests.slice(0, 2);

  return (
    <View className="flex-1 bg-[#080508]">
      {/* Page Header */}
      <View className="flex-row flex-wrap items-center justify-between gap-3 px-5 pb-4 pt-5">
        <View className="flex-1">
          <Text className="text-2xl font-bold tracking-tight text-white">
            Friends
          </Text>
          <Text className="mt-0.5 text-xs text-zinc-400">
            Connect with people, manage your friends and requests.
          </Text>
        </View>

        <Pressable
          onPress={() => setAddModalOpen(true)}
          className="flex-row items-center gap-2 rounded-xl bg-[#E51937] px-4 py-2.5"
        >
          <UserPlus size={16} color="#ffffff" />
          <Text className="text-sm font-semibold text-white">Add Friend</Text>
        </Pressable>
      </View>

      {/* Main Content */}
      <ScrollView
        className="flex-1"
        contentContainerClassName={`gap-5 px-5 pb-6 ${
          isLarge ? "flex-row items-start" : "flex-col"
        }`}
      >
        {/* LEFT COLUMN: Searchable Friends List */}
        <View
          className={`overflow-hidden rounded-2xl border border-white/10 bg-[#0e0a0e] ${
            isLarge ? "w-[360px]" : "w-full"
          }`}
        >
          <View className="p-3.5 pb-2.5">
            <View className="flex-row items-center rounded-xl border border-white/10 bg-white/5 px-3">
              <Search size={16} color="#a1a1aa" />
              <TextInput
                value={friendSearch}
                onChangeText={setFriendSearch}
                placeholder="Search friends..."
                placeholderTextColor="#71717a"
                className="ml-2 h-10 flex-1 text-sm text-white"
              />
              {friendSearch ? (
                <Pressable
                  onPress={() => setFriendSearch("")}
                  accessibilityLabel="Clear search"
                  className="p-1"
                >
                  <X size={14} color="#a1a1aa" />
                </Pressable>
              ) : null}
            </View>

            {/* Filter Pills */}
            <View className="mt-3 flex-row flex-wrap items-center gap-2">
              <Pressable
                onPress={() => setLeftFilter("ALL")}
                className={`rounded-full px-3 py-1 ${
                  leftFilter === "ALL"
                    ? "bg-[#E51937]"
                    : "border border-white/10 bg-white/5"
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    leftFilter === "ALL" ? "text-white" : "text-zinc-300"
                  }`}
                >
                  All ({friends.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setLeftFilter("RECENT")}
                className={`rounded-full px-3 py-1 ${
                  leftFilter === "RECENT"
                    ? "bg-[#E51937]"
                    : "border border-white/10 bg-white/5"
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    leftFilter === "RECENT" ? "text-white" : "text-zinc-300"
                  }`}
                >
                  Recent ({recentCount})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setLeftFilter("SENT")}
                className={`rounded-full px-3 py-1 ${
                  leftFilter === "SENT"
                    ? "bg-[#E51937]"
                    : "border border-white/10 bg-white/5"
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    leftFilter === "SENT" ? "text-white" : "text-zinc-300"
                  }`}
                >
                  Sent ({sentRequests.length})
                </Text>
              </Pressable>
            </View>
          </View>

          {/* List Body */}
          <View className="px-2.5 pb-3">
            {leftFilter === "SENT" ? (
              requestsLoading ? (
                <View className="gap-2 p-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <View
                      key={i}
                      className="h-14 rounded-xl bg-white/5"
                    />
                  ))}
                </View>
              ) : sentRequests.length === 0 ? (
                <Text className="px-4 py-10 text-center text-xs text-zinc-500">
                  No pending sent requests.
                </Text>
              ) : (
                <View className="gap-1.5">
                  {sentRequests.map((req) => {
                    const name =
                      req.addressee?.profile?.displayName ||
                      req.addressee?.username ||
                      "Unknown user";
                    const busy = processingId === req.id;

                    return (
                      <View
                        key={req.id}
                        className="flex-row items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"
                      >
                        <View className="min-w-0 flex-1 flex-row items-center gap-3">
                          <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10">
                            <Text className="text-xs font-semibold text-zinc-200">
                              {name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View className="min-w-0 flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-sm font-medium text-white"
                            >
                              {name}
                            </Text>
                            {req.addressee?.username ? (
                              <Text
                                numberOfLines={1}
                                className="text-xs text-zinc-400"
                              >
                                @{req.addressee.username}
                              </Text>
                            ) : null}
                          </View>
                        </View>

                        <Pressable
                          disabled={busy}
                          onPress={() => void handleCancelOrReject(req.id)}
                          className={`rounded-lg border border-[#E51937]/40 px-2.5 py-1 ${
                            busy ? "opacity-50" : ""
                          }`}
                        >
                          <Text className="text-xs font-medium text-[#ff8da0]">
                            {busy ? "..." : "Cancel"}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )
            ) : friendsLoading ? (
              <View className="gap-2 p-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <View
                    key={i}
                    className="flex-row items-center gap-3 rounded-xl px-2 py-2.5"
                  >
                    <View className="h-10 w-10 rounded-full bg-white/10" />
                    <View className="flex-1 gap-2">
                      <View className="h-3.5 w-2/3 rounded bg-white/10" />
                      <View className="h-3 w-1/2 rounded bg-white/5" />
                    </View>
                  </View>
                ))}
              </View>
            ) : friendsError ? (
              <View className="m-2 rounded-xl border border-[#E51937]/30 bg-[#E51937]/10 p-4">
                <Text className="text-center text-xs text-[#ff8da0]">
                  {friendsError}
                </Text>
              </View>
            ) : filteredFriends.length === 0 ? (
              <View className="items-center px-4 py-10">
                <Users size={28} color="#52525b" />
                <Text className="mt-2.5 text-center text-xs text-zinc-400">
                  {friendSearch.trim()
                    ? "No matching friends found."
                    : "No friends yet."}
                </Text>
                {!friendSearch.trim() && (
                  <Pressable
                    onPress={() => setAddModalOpen(true)}
                    className="mt-3 rounded-lg border border-[#E51937]/40 bg-[#E51937]/15 px-3 py-1.5"
                  >
                    <Text className="text-xs font-medium text-[#ff8da0]">
                      Find people
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View className="gap-1">
                {filteredFriends.map((friend) => {
                  const isSelected = selectedFriendId === friend.userId;
                  const opening = startingChatId === friend.userId;

                  return (
                    <Pressable
                      key={friend.userId}
                      onPress={() => setSelectedFriendId(friend.userId)}
                      className={`flex-row items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 ${
                        isSelected
                          ? "border-[#E51937]/60 bg-[#E51937]/15"
                          : "border-transparent"
                      }`}
                    >
                      <View className="min-w-0 flex-1 flex-row items-center gap-3">
                        {friend.avatarUrl ? (
                          <Image
                            source={{ uri: friend.avatarUrl }}
                            className="h-10 w-10 shrink-0 rounded-full border border-white/10"
                            resizeMode="cover"
                          />
                        ) : (
                          <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#26141b]">
                            <Text className="text-sm font-semibold text-white">
                              {friend.displayName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        <View className="min-w-0 flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-sm font-semibold text-white"
                          >
                            {friend.displayName}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-xs text-zinc-400"
                          >
                            {formatRelativeActivity(friend.lastActivityAt) ||
                              (friend.username ? `@${friend.username}` : "")}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1">
                        <Pressable
                          disabled={opening}
                          onPress={() => void handleOpenChat(friend.userId)}
                          accessibilityLabel={`Message ${friend.displayName}`}
                          className={`h-8 w-8 items-center justify-center rounded-lg ${
                            opening ? "opacity-50" : ""
                          }`}
                        >
                          <MessageSquare size={16} color="#a1a1aa" />
                        </Pressable>

                        <Pressable
                          onPress={() => setSelectedFriendId(friend.userId)}
                          accessibilityLabel="More options"
                          className="h-8 w-8 items-center justify-center rounded-lg"
                        >
                          <MoreVertical size={16} color="#71717a" />
                        </Pressable>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>

        {/* RIGHT COLUMN: Friend Requests + Your Friends Grid */}
        <View className="flex-1 gap-5">
          {/* Friend Requests Card */}
          <View className="rounded-2xl border border-white/10 bg-[#0e0a0e] p-5">
            <View className="mb-4 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2.5">
                <Text className="text-base font-semibold text-white">
                  Friend Requests
                </Text>
                {requests.length > 0 && (
                  <View className="h-5 min-w-5 items-center justify-center rounded-full bg-[#E51937] px-1.5">
                    <Text className="text-[11px] font-semibold text-white">
                      {requests.length}
                    </Text>
                  </View>
                )}
              </View>

              {(requests.length > 2 || sentRequests.length > 0) && (
                <Pressable
                  onPress={() => setShowAllRequests((prev) => !prev)}
                  className="flex-row items-center gap-1"
                >
                  <Text className="text-xs font-medium text-[#ff5c77]">
                    {showAllRequests ? "Show Less" : "View All"}
                  </Text>
                  <ArrowRight size={14} color="#ff5c77" />
                </Pressable>
              )}
            </View>

            {requestsError ? (
              <View className="mb-3 rounded-xl border border-[#E51937]/35 bg-[#E51937]/10 px-3.5 py-2.5">
                <Text className="text-xs text-[#ff8da0]">{requestsError}</Text>
              </View>
            ) : null}

            {requestsLoading ? (
              <View className="gap-3">
                <View className="h-24 rounded-2xl bg-white/5" />
                <View className="h-24 rounded-2xl bg-white/5" />
              </View>
            ) : visibleIncomingRequests.length === 0 ? (
              <View className="rounded-xl border border-white/5 bg-white/5 py-5">
                <Text className="text-center text-xs text-zinc-500">
                  No incoming friend requests right now.
                </Text>
              </View>
            ) : (
              <View className="gap-3">
                {visibleIncomingRequests.map((req) => {
                  const name =
                    req.requester?.profile?.displayName ||
                    req.requester?.username ||
                    "Unknown user";
                  const avatarUrl = req.requester?.profile?.avatarUrl ?? null;
                  const busy = processingId === req.id;

                  return (
                    <View
                      key={req.id}
                      className="rounded-2xl border border-white/10 bg-[#170e14] p-4"
                    >
                      <View className="flex-row items-center gap-3">
                        {avatarUrl ? (
                          <Image
                            source={{ uri: avatarUrl }}
                            className="h-12 w-12 shrink-0 rounded-full border border-white/15"
                            resizeMode="cover"
                          />
                        ) : (
                          <View className="h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E51937]">
                            <Text className="text-sm font-bold text-white">
                              {name.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        <View className="min-w-0 flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-sm font-semibold text-white"
                          >
                            {name}
                          </Text>
                          <Text
                            numberOfLines={1}
                            className="text-xs text-zinc-400"
                          >
                            Wants to be your friend
                          </Text>
                        </View>
                      </View>

                      <View className="mt-4 flex-row gap-2.5">
                        <Pressable
                          disabled={busy}
                          onPress={() => void handleAcceptRequest(req.id)}
                          className={`flex-1 items-center rounded-xl bg-[#E51937] py-2 ${
                            busy ? "opacity-50" : ""
                          }`}
                        >
                          <Text className="text-xs font-semibold text-white">
                            {busy ? "..." : "Accept"}
                          </Text>
                        </Pressable>

                        <Pressable
                          disabled={busy}
                          onPress={() => void handleCancelOrReject(req.id)}
                          className={`flex-1 items-center rounded-xl border border-white/10 bg-white/5 py-2 ${
                            busy ? "opacity-50" : ""
                          }`}
                        >
                          <Text className="text-xs font-semibold text-zinc-200">
                            {busy ? "..." : "Reject"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Your Friends Grid Card */}
          <View className="rounded-2xl border border-white/10 bg-[#0e0a0e] p-5">
            <View className="mb-4 flex-row items-center justify-between gap-2">
              <Text className="text-base font-semibold text-white">
                Your Friends ({friends.length})
              </Text>

              <Pressable
                onPress={() => setSortMenuOpen((open) => !open)}
                className="flex-row items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5"
              >
                <Text className="text-xs font-medium text-zinc-200">
                  {sortMode === "RECENT" ? "Recently Active" : "Name (A–Z)"}
                </Text>
                {sortMenuOpen ? (
                  <ChevronUp size={14} color="#a1a1aa" />
                ) : (
                  <ChevronDown size={14} color="#a1a1aa" />
                )}
              </Pressable>
            </View>

            {sortMenuOpen && (
              <View className="mb-3 gap-1 rounded-xl border border-white/10 bg-[#161015] p-1">
                <Pressable
                  onPress={() => {
                    setSortMode("RECENT");
                    setSortMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 ${
                    sortMode === "RECENT" ? "bg-[#E51937]/20" : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      sortMode === "RECENT"
                        ? "font-medium text-white"
                        : "text-zinc-300"
                    }`}
                  >
                    Recently Active
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSortMode("NAME");
                    setSortMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2 ${
                    sortMode === "NAME" ? "bg-[#E51937]/20" : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      sortMode === "NAME"
                        ? "font-medium text-white"
                        : "text-zinc-300"
                    }`}
                  >
                    Name (A–Z)
                  </Text>
                </Pressable>
              </View>
            )}

            {friendsLoading ? (
              <View className="gap-3">
                <View className="h-32 rounded-2xl bg-white/5" />
                <View className="h-32 rounded-2xl bg-white/5" />
              </View>
            ) : sortedFriends.length === 0 ? (
              <View className="items-center rounded-2xl border border-dashed border-white/10 bg-white/5 px-6 py-10">
                <Users size={32} color="#71717a" />
                <Text className="mt-3 text-sm font-medium text-zinc-300">
                  No friends to display yet
                </Text>
                <Text className="mt-1 max-w-xs text-center text-xs text-zinc-500">
                  Use &ldquo;Add Friend&rdquo; to search for people and start
                  chatting.
                </Text>
              </View>
            ) : (
              <View className="flex-row flex-wrap gap-3">
                {sortedFriends.map((friend) => {
                  const isSelected = selectedFriendId === friend.userId;
                  const opening = startingChatId === friend.userId;

                  return (
                    <Pressable
                      key={friend.userId}
                      disabled={opening}
                      onPress={() => void handleOpenChat(friend.userId)}
                      className={`min-w-[140px] flex-1 items-center rounded-2xl border p-5 ${
                        opening ? "opacity-50" : ""
                      } ${
                        isSelected
                          ? "border-[#E51937]/50 bg-[#E51937]/15"
                          : "border-white/10 bg-white/5"
                      }`}
                    >
                      {friend.avatarUrl ? (
                        <Image
                          source={{ uri: friend.avatarUrl }}
                          className="h-14 w-14 rounded-full border border-white/15"
                          resizeMode="cover"
                        />
                      ) : (
                        <View className="h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-[#26141b]">
                          <Text className="text-lg font-bold text-white">
                            {friend.displayName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}

                      <Text
                        numberOfLines={1}
                        className="mt-3 text-sm font-semibold text-white"
                      >
                        {friend.displayName}
                      </Text>

                      <Text
                        numberOfLines={1}
                        className="mt-1 text-xs text-zinc-400"
                      >
                        {opening
                          ? "Opening chat..."
                          : formatRelativeActivity(friend.lastActivityAt) ||
                            (friend.username ? `@${friend.username}` : "")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Add Friend Modal */}
      <Modal
        visible={addModalOpen}
        transparent
        animationType="fade"
        onRequestClose={closeAddModal}
      >
        <Pressable
          onPress={closeAddModal}
          className="flex-1 items-center justify-center bg-black/75 p-4"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#140d12]"
          >
            <View className="flex-row items-center justify-between border-b border-white/10 px-5 py-4">
              <Text className="text-base font-semibold text-white">
                Add Friend
              </Text>
              <Pressable
                onPress={closeAddModal}
                accessibilityLabel="Close modal"
                className="rounded-lg p-1.5"
              >
                <X size={16} color="#a1a1aa" />
              </Pressable>
            </View>

            <View className="border-b border-white/10 p-3.5">
              <View className="flex-row items-center rounded-xl border border-white/10 bg-white/5 px-3">
                <Search size={16} color="#a1a1aa" />
                <TextInput
                  value={searchQuery}
                  onChangeText={(value) => {
                    setSearchQuery(value);
                    if (!value.trim()) {
                      setSearchResults([]);
                      setSearchError(null);
                    }
                  }}
                  placeholder="Search by username or name..."
                  placeholderTextColor="#71717a"
                  autoFocus
                  className="ml-2 h-10 flex-1 text-sm text-white"
                />
              </View>
            </View>

            <ScrollView className="max-h-80 min-h-40 p-3">
              {!searchQuery.trim() ? (
                <Text className="p-6 text-center text-xs text-zinc-500">
                  Type a name or username to find people on OT Chat.
                </Text>
              ) : searching ? (
                <Text className="p-6 text-center text-xs text-zinc-400">
                  Searching users...
                </Text>
              ) : searchError ? (
                <Text className="p-6 text-center text-xs text-[#ff8da0]">
                  {searchError}
                </Text>
              ) : searchResults.length === 0 ? (
                <Text className="p-6 text-center text-xs text-zinc-500">
                  No users found matching &ldquo;{searchQuery.trim()}&rdquo;.
                </Text>
              ) : (
                <View className="gap-1.5">
                  {searchResults.map((u) => {
                    const name = u.profile?.displayName || u.username;
                    const status = u.friendshipStatus ?? "NONE";
                    const busy =
                      processingId === u.id || startingChatId === u.id;

                    return (
                      <View
                        key={u.id}
                        className="flex-row items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5"
                      >
                        <View className="min-w-0 flex-1 flex-row items-center gap-3">
                          {u.profile?.avatarUrl ? (
                            <Image
                              source={{ uri: u.profile.avatarUrl }}
                              className="h-10 w-10 shrink-0 rounded-full"
                              resizeMode="cover"
                            />
                          ) : (
                            <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E51937]">
                              <Text className="text-sm font-semibold text-white">
                                {name.charAt(0).toUpperCase()}
                              </Text>
                            </View>
                          )}
                          <View className="min-w-0 flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-sm font-medium text-white"
                            >
                              {name}
                            </Text>
                            <Text
                              numberOfLines={1}
                              className="text-xs text-zinc-400"
                            >
                              @{u.username}
                            </Text>
                          </View>
                        </View>

                        <View className="shrink-0">
                          {status === "ACCEPTED" && (
                            <Pressable
                              disabled={busy}
                              onPress={() => {
                                closeAddModal();
                                void handleOpenChat(u.id);
                              }}
                              className={`flex-row items-center gap-1.5 rounded-lg bg-[#E51937] px-3 py-1.5 ${
                                busy ? "opacity-50" : ""
                              }`}
                            >
                              <MessageSquare size={14} color="#ffffff" />
                              <Text className="text-xs font-medium text-white">
                                Message
                              </Text>
                            </Pressable>
                          )}
                          {status === "NONE" && (
                            <Pressable
                              disabled={busy}
                              onPress={() => void handleSendFriendRequest(u.id)}
                              className={`flex-row items-center gap-1.5 rounded-lg bg-[#E51937] px-3 py-1.5 ${
                                busy ? "opacity-50" : ""
                              }`}
                            >
                              <UserPlus size={14} color="#ffffff" />
                              <Text className="text-xs font-medium text-white">
                                {processingId === u.id
                                  ? "Sending..."
                                  : "Add Friend"}
                              </Text>
                            </Pressable>
                          )}
                          {status === "PENDING_SENT" && (
                            <Pressable
                              disabled={busy}
                              onPress={() => void handleCancelSearchRequest(u)}
                              className={`rounded-lg border border-[#E51937]/40 px-3 py-1.5 ${
                                busy ? "opacity-50" : ""
                              }`}
                            >
                              <Text className="text-xs font-medium text-[#ff8da0]">
                                {processingId === u.id ? "..." : "Cancel"}
                              </Text>
                            </Pressable>
                          )}
                          {status === "PENDING_RECEIVED" && (
                            <View className="rounded-lg border border-white/10 px-2.5 py-1">
                              <Text className="text-xs text-zinc-400">
                                Requested you
                              </Text>
                            </View>
                          )}
                          {status === "BLOCKED" && (
                            <View className="rounded-lg border border-[#E51937]/40 px-2.5 py-1">
                              <Text className="text-xs text-[#ff8da0]">
                                Blocked
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
