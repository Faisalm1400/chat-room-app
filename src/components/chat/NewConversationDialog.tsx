import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import axios from "axios";
import { Search, X } from "lucide-react-native";

import { searchUsers } from "@/lib/users-api";
import { cancelFriendRequest, sendFriendRequest } from "@/lib/friends-api";
import type { User } from "@/types/auth";

interface NewConversationDialogProps {
  open: boolean;
  currentUserId: string;
  loading?: boolean;
  onClose: () => void;
  onCreate: (userId: string) => Promise<void>;
}

export function NewConversationDialog({
  open,
  currentUserId,
  loading = false,
  onClose,
  onCreate,
}: NewConversationDialogProps) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [friendLoading, setFriendLoading] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const search = query.trim();
    if (!search) {
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        setUsersLoading(true);
        setError(null);

        const result = await searchUsers(search, 1, 20);
        if (controller.signal.aborted) {
          return;
        }

        setUsers(result.users);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }

        console.error("Failed to search users:", err);
        setUsers([]);
        setError("Failed to search users");
      } finally {
        if (!controller.signal.aborted) {
          setUsersLoading(false);
        }
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [query, open]);

  if (!open) {
    return null;
  }

  const availableUsers = users.filter((user) => user.id !== currentUserId);
  const selectedUser = availableUsers.find(
    (user) => user.id === selectedUserId,
  );

  const handleCreate = async () => {
    if (!selectedUserId || loading) {
      return;
    }

    try {
      await onCreate(selectedUserId);
      setSelectedUserId(null);
      setQuery("");
      setUsers([]);
      setError(null);
    } catch (err) {
      console.error("Failed to create conversation:", err);
      setError(
        err instanceof Error ? err.message : "Failed to create conversation",
      );
    }
  };

  const handleAddFriend = async (userId: string) => {
    if (loading || friendLoading) return;

    try {
      setFriendLoading(userId);
      setError(null);

      const response = await sendFriendRequest(userId);

      setUsers((current) =>
        current.map((user) =>
          user.id === userId
            ? {
                ...user,
                friendshipStatus: "PENDING_SENT",
                friendshipId: response.data.id,
              }
            : user,
        ),
      );
    } catch (err) {
      console.error("Failed to send friend request:", err);

      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message ?? "Failed to send friend request");
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to send friend request",
        );
      }
    } finally {
      setFriendLoading(null);
    }
  };

  const handleCancelFriendRequest = async (user: User) => {
    if (loading || friendLoading) {
      return;
    }

    if (user.friendshipStatus !== "PENDING_SENT") {
      return;
    }

    if (!user.friendshipId) {
      setError("Friend request ID not found");
      return;
    }

    try {
      setFriendLoading(user.id);
      setError(null);

      await cancelFriendRequest(user.friendshipId);

      setUsers((current) =>
        current.map((currentUser) =>
          currentUser.id === user.id
            ? {
                ...currentUser,
                friendshipStatus: "NONE",
                friendshipId: undefined,
              }
            : currentUser,
        ),
      );
    } catch (err) {
      console.error("Failed to cancel friend request:", err);

      if (axios.isAxiosError(err)) {
        setError(
          err.response?.data?.message ?? "Failed to cancel friend request",
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to cancel friend request",
        );
      }
    } finally {
      setFriendLoading(null);
    }
  };

  const renderFriendAction = (user: User) => {
    const status = user.friendshipStatus ?? "NONE";
    const isLoading = friendLoading === user.id;
    const isDisabled = loading || usersLoading || !!friendLoading;

    if (status === "NONE") {
      return (
        <Pressable
          disabled={isDisabled}
          onPress={() => void handleAddFriend(user.id)}
          className={`shrink-0 rounded-lg bg-[#E51937] px-3 py-1.5 ${
            isDisabled ? "opacity-50" : ""
          }`}
        >
          <Text className="text-xs font-medium text-white">
            {isLoading ? "Sending..." : "Add Friend"}
          </Text>
        </Pressable>
      );
    }

    if (status === "PENDING_SENT") {
      return (
        <Pressable
          disabled={isDisabled}
          onPress={() => void handleCancelFriendRequest(user)}
          className={`shrink-0 rounded-lg border border-[#E51937]/40 px-3 py-1.5 ${
            isDisabled ? "opacity-50" : ""
          }`}
        >
          <Text className="text-xs font-medium text-[#ff8da0]">
            {isLoading ? "Cancelling..." : "Cancel Request"}
          </Text>
        </Pressable>
      );
    }

    if (status === "PENDING_RECEIVED") {
      return (
        <View className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5">
          <Text className="text-xs font-medium text-zinc-400">
            Request Received
          </Text>
        </View>
      );
    }

    if (status === "ACCEPTED") {
      return (
        <View className="shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5">
          <Text className="text-xs font-medium text-emerald-300">Friend</Text>
        </View>
      );
    }

    if (status === "BLOCKED") {
      return (
        <View className="shrink-0 rounded-lg border border-[#E51937]/40 px-3 py-1.5">
          <Text className="text-xs font-medium text-[#ff8da0]">Blocked</Text>
        </View>
      );
    }

    return null;
  };

  const handleClose = () => {
    if (loading || friendLoading) {
      return;
    }

    setSelectedUserId(null);
    setQuery("");
    setUsers([]);
    setError(null);
    setUsersLoading(false);
    onClose();
  };

  const startDisabled =
    !selectedUser ||
    loading ||
    usersLoading ||
    !!friendLoading ||
    selectedUser.friendshipStatus !== "ACCEPTED";

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable
        onPress={handleClose}
        className="flex-1 items-center justify-center bg-black/75 p-4"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#140d12]"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between border-b border-white/10 px-5 py-4">
            <Text className="text-base font-semibold text-white">
              New Conversation
            </Text>

            <Pressable
              onPress={handleClose}
              disabled={loading || !!friendLoading}
              accessibilityLabel="Close dialog"
              className="rounded-lg p-1.5"
            >
              <X size={16} color="#a1a1aa" />
            </Pressable>
          </View>

          {/* Search */}
          <View className="border-b border-white/10 p-3.5">
            <View className="flex-row items-center rounded-xl border border-white/10 bg-white/5 px-3">
              <Search size={16} color="#a1a1aa" />
              <TextInput
                value={query}
                onChangeText={(value) => {
                  setQuery(value);

                  if (!value.trim()) {
                    setUsers([]);
                    setSelectedUserId(null);
                    setError(null);
                  }
                }}
                placeholder="Search by username or name..."
                placeholderTextColor="#71717a"
                editable={!loading && !friendLoading}
                autoFocus
                className="ml-2 h-10 flex-1 text-sm text-white"
              />
            </View>
          </View>

          {/* Users */}
          <ScrollView className="max-h-80 min-h-40 p-3">
            {!query.trim() ? (
              <Text className="p-6 text-center text-sm text-zinc-500">
                Search for a user to start a conversation.
              </Text>
            ) : usersLoading ? (
              <Text className="p-6 text-center text-sm text-zinc-400">
                Searching...
              </Text>
            ) : error ? (
              <Text className="p-6 text-center text-sm text-[#ff8da0]">
                {error}
              </Text>
            ) : availableUsers.length === 0 ? (
              <Text className="p-6 text-center text-sm text-zinc-500">
                No users found.
              </Text>
            ) : (
              <View className="gap-1.5">
                {availableUsers.map((user) => {
                  const name = user.profile?.displayName ?? user.username;
                  const selected = selectedUserId === user.id;
                  const status = user.friendshipStatus ?? "NONE";

                  return (
                    <Pressable
                      key={user.id}
                      onPress={() => setSelectedUserId(user.id)}
                      className={`w-full flex-row items-center gap-3 rounded-xl border p-3 ${
                        selected
                          ? "border-[#E51937]/50 bg-[#E51937]/15"
                          : "border-transparent bg-white/5"
                      }`}
                    >
                      <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E51937]">
                        <Text className="text-sm font-semibold text-white">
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
                        <Text
                          numberOfLines={1}
                          className="text-xs text-zinc-400"
                        >
                          @{user.username}
                        </Text>

                        {status === "PENDING_SENT" && (
                          <Text className="text-[11px] text-zinc-400">
                            Friend request sent
                          </Text>
                        )}
                        {status === "PENDING_RECEIVED" && (
                          <Text className="text-[11px] text-[#ff8da0]">
                            Friend request received
                          </Text>
                        )}
                        {status === "BLOCKED" && (
                          <Text className="text-[11px] text-[#ff8da0]">
                            Blocked
                          </Text>
                        )}
                      </View>

                      {renderFriendAction(user)}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View className="flex-row justify-end gap-2 border-t border-white/10 px-5 py-4">
            <Pressable
              onPress={handleClose}
              disabled={loading || !!friendLoading}
              className="rounded-xl border border-white/10 px-4 py-2"
            >
              <Text className="text-sm text-zinc-300">Cancel</Text>
            </Pressable>

            <Pressable
              disabled={startDisabled}
              onPress={() => void handleCreate()}
              className={`rounded-xl bg-[#E51937] px-4 py-2 ${
                startDisabled ? "opacity-40" : ""
              }`}
            >
              <Text className="text-sm font-medium text-white">
                {loading ? "Opening..." : "Start Chat"}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
