import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";

import { useFriendRequests } from "@/hooks/useFriendRequests";

export function FriendRequestNotification() {
  const {
    requests,
    sentRequests,
    loading,
    acceptRequest,
    cancelRequest,
  } = useFriendRequests();

  const [open, setOpen] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const handleAccept = async (requestId: string) => {
    try {
      setProcessingId(requestId);
      await acceptRequest(requestId);
    } catch (error) {
      console.error("Failed to accept friend request:", error);
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancel = async (requestId: string) => {
    try {
      setProcessingId(requestId);
      await cancelRequest(requestId);
    } catch (error) {
      console.error("Failed to cancel friend request:", error);
    } finally {
      setProcessingId(null);
    }
  };

  const totalRequests = requests.length + sentRequests.length;

  if (totalRequests === 0 && !loading) {
    return null;
  }

  return (
    <View className="border-b border-white/10 bg-[#100b10]">
      <Pressable
        onPress={() => setOpen((current) => !current)}
        className="flex-row items-center justify-between px-4 py-2.5"
      >
        <View className="flex-row items-center gap-2">
          <Text className="text-xs font-medium text-zinc-300">
            Friend Requests
          </Text>

          {totalRequests > 0 && (
            <View className="h-4 min-w-4 items-center justify-center rounded-full bg-[#E51937] px-1">
              <Text className="text-[10px] font-semibold text-white">
                {totalRequests}
              </Text>
            </View>
          )}
        </View>

        {open ? (
          <ChevronUp size={14} color="#a1a1aa" />
        ) : (
          <ChevronDown size={14} color="#a1a1aa" />
        )}
      </Pressable>

      {open && (
        <ScrollView className="max-h-72 border-t border-white/10 bg-[#0c080c]">
          {loading ? (
            <Text className="p-4 text-center text-xs text-zinc-400">
              Loading requests...
            </Text>
          ) : (
            <View>
              {/* Incoming */}
              <View>
                <View className="border-b border-white/5 bg-white/5 px-4 py-1.5">
                  <Text className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Incoming Requests
                  </Text>
                </View>

                {requests.length === 0 ? (
                  <Text className="px-4 py-2.5 text-xs text-zinc-500">
                    No incoming requests
                  </Text>
                ) : (
                  <View>
                    {requests.map((request) => {
                      const requester = request.requester;
                      const name =
                        requester?.profile?.displayName ??
                        requester?.username ??
                        "Unknown user";
                      const processing = processingId === request.id;

                      return (
                        <View
                          key={request.id}
                          className="flex-row items-center gap-2.5 border-b border-white/5 p-3"
                        >
                          <View className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E51937]/20">
                            <Text className="text-xs font-semibold text-[#ff8da0]">
                              {name.charAt(0).toUpperCase()}
                            </Text>
                          </View>

                          <View className="min-w-0 flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-xs font-medium text-white"
                            >
                              {name}
                            </Text>
                            {requester?.username ? (
                              <Text
                                numberOfLines={1}
                                className="text-[11px] text-zinc-400"
                              >
                                @{requester.username}
                              </Text>
                            ) : null}
                          </View>

                          <View className="flex-row gap-1.5">
                            <Pressable
                              disabled={processing}
                              onPress={() => void handleCancel(request.id)}
                              className={`rounded-md border border-white/10 px-2 py-1 ${
                                processing ? "opacity-50" : ""
                              }`}
                            >
                              <Text className="text-[11px] font-medium text-zinc-300">
                                {processing ? "..." : "Reject"}
                              </Text>
                            </Pressable>
                            <Pressable
                              disabled={processing}
                              onPress={() => void handleAccept(request.id)}
                              className={`rounded-md bg-[#E51937] px-2 py-1 ${
                                processing ? "opacity-50" : ""
                              }`}
                            >
                              <Text className="text-[11px] font-medium text-white">
                                {processing ? "..." : "Accept"}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Sent */}
              <View>
                <View className="border-y border-white/5 bg-white/5 px-4 py-1.5">
                  <Text className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Sent Requests
                  </Text>
                </View>

                {sentRequests.length === 0 ? (
                  <Text className="px-4 py-2.5 text-xs text-zinc-500">
                    No pending sent requests
                  </Text>
                ) : (
                  <View>
                    {sentRequests.map((request) => {
                      const addressee = request.addressee;
                      const name =
                        addressee?.profile?.displayName ??
                        addressee?.username ??
                        "Unknown user";
                      const processing = processingId === request.id;

                      return (
                        <View
                          key={request.id}
                          className="flex-row items-center gap-2.5 border-b border-white/5 p-3"
                        >
                          <View className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
                            <Text className="text-xs font-semibold text-zinc-200">
                              {name.charAt(0).toUpperCase()}
                            </Text>
                          </View>

                          <View className="min-w-0 flex-1">
                            <Text
                              numberOfLines={1}
                              className="text-xs font-medium text-white"
                            >
                              {name}
                            </Text>
                            {addressee?.username ? (
                              <Text
                                numberOfLines={1}
                                className="text-[11px] text-zinc-400"
                              >
                                @{addressee.username}
                              </Text>
                            ) : null}
                          </View>

                          <Pressable
                            disabled={processing}
                            onPress={() => void handleCancel(request.id)}
                            className={`rounded-md border border-[#E51937]/40 px-2 py-1 ${
                              processing ? "opacity-50" : ""
                            }`}
                          >
                            <Text className="text-[11px] font-medium text-[#ff8da0]">
                              {processing ? "..." : "Cancel"}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
