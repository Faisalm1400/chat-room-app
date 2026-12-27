import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import {
  ArrowLeft,
  Lock,
  MessageCircle,
  MoreVertical,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Users,
  Video,
} from "lucide-react-native";

import { E2EECheckerDialog } from "@/components/chat/E2EECheckerDialog";
import { MessageItem } from "@/components/chat/MessageItem";
import { useChat } from "@/hooks/useChat";
import {
  useConversationE2EE,
  type DecryptedChatMessage,
} from "@/hooks/useConversationE2EE";
import { useCall } from "@/providers/CallProvider";
import type { User } from "@/types/auth";
import type { ConversationType } from "@/types/conversation";
import { ChatAmbientBackdrop } from "./ChatAmbientBackdrop";
import { MessageInput } from "./MessageInput";

interface ChatConversationProps {
  conversationId: string;
  conversationName: string;
  conversationType: ConversationType;
  avatarUrl: string | null;
  receiverId: string;
  user: User;
  onBack?: () => void;
}

const BOTTOM_THRESHOLD = 100;

export function ChatConversation({
  conversationId,
  conversationName,
  conversationType,
  avatarUrl,
  receiverId,
  onBack,
  user,
}: ChatConversationProps) {
  const { messages, loading, error, connected, send, markSeen } =
    useChat(conversationId);

  const e2ee = useConversationE2EE({
    conversationId,
    currentUserId: user.id,
    messages,
    messagesLoading: loading,
    connected,
    sendRawMessage: send,
  });

  const { initiateCall, isConnecting, error: callError } = useCall();

  const flatListRef = useRef<FlatList<DecryptedChatMessage> | null>(null);
  const previousMessageCountRef = useRef(0);
  const isInitialLoadRef = useRef(true);
  const isAtBottomRef = useRef(true);

  const [newMessageCount, setNewMessageCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [checkerOpen, setCheckerOpen] = useState(false);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const distanceFromBottom =
      contentSize.height - contentOffset.y - layoutMeasurement.height;
    const atBottom = distanceFromBottom <= BOTTOM_THRESHOLD;

    isAtBottomRef.current = atBottom;
    if (atBottom) {
      setNewMessageCount(0);
    }
  };

  const visibleCount = e2ee.visibleMessages.length;

  useEffect(() => {
    if (visibleCount === 0) {
      return;
    }

    if (isInitialLoadRef.current) {
      isInitialLoadRef.current = false;
      previousMessageCountRef.current = visibleCount;
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 50);
      return;
    }

    const previousCount = previousMessageCountRef.current;
    const newMessages = visibleCount - previousCount;
    previousMessageCountRef.current = visibleCount;

    if (newMessages <= 0) return;

    if (isAtBottomRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 50);
      return;
    }

    setNewMessageCount((count) => count + newMessages);
  }, [visibleCount]);

  const scrollToBottom = () => {
    flatListRef.current?.scrollToEnd({ animated: true });
    isAtBottomRef.current = true;
    setNewMessageCount(0);
  };

  const handleAudioCall = () => {
    if (!receiverId) return;
    initiateCall(conversationId, receiverId, "AUDIO");
  };

  const handleVideoCall = () => {
    if (!receiverId) return;
    initiateCall(conversationId, receiverId, "VIDEO");
  };

  const canCall = Boolean(receiverId) && connected && !isConnecting;

  const e2eeBadgeLabel =
    e2ee.status === "active"
      ? "Active"
      : e2ee.status === "awaiting_peer"
        ? "Pending"
        : "Off";

  const e2eeBadgeClass =
    e2ee.status === "active"
      ? "bg-emerald-500/15 border-emerald-500/30"
      : e2ee.status === "unsupported"
        ? "bg-[#E51937]/20 border-[#E51937]/40"
        : "bg-amber-400/15 border-amber-400/30";

  const e2eeBadgeTextClass =
    e2ee.status === "active"
      ? "text-emerald-300"
      : e2ee.status === "unsupported"
        ? "text-[#ff8da0]"
        : "text-amber-200";

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="relative flex-1 bg-[#080508]"
    >
      <ChatAmbientBackdrop />

      {/* Header */}
      <View className="z-20 h-[72px] flex-row items-center justify-between border-b border-white/10 bg-[#0e0a0e] px-4">
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          {onBack && (
            <Pressable
              onPress={onBack}
              accessibilityLabel="Back to conversations"
              className="h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5"
            >
              <ArrowLeft size={16} color="#e4e4e7" />
            </Pressable>
          )}

          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              className="h-10 w-10 shrink-0 rounded-full border border-white/15"
              resizeMode="cover"
            />
          ) : conversationType === "GROUP" ? (
            <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10">
              <Users size={20} color="#e4e4e7" />
            </View>
          ) : (
            <View className="h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#E51937]">
              <Text className="text-sm font-semibold text-white">
                {conversationName.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}

          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="text-sm font-semibold text-white"
            >
              {conversationName}
            </Text>

            <View className="mt-0.5 flex-row items-center gap-1.5">
              <View
                className={`h-2 w-2 rounded-full ${
                  connected ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              <Text className="text-xs text-zinc-400">
                {connected ? "Connected" : "Connecting..."}
              </Text>
              {e2ee.isReady && (
                <>
                  <Text className="text-xs text-zinc-600">•</Text>
                  <View className="flex-row items-center gap-1">
                    <Lock size={11} color="#34d399" />
                    <Text className="text-xs text-emerald-400">E2EE</Text>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>

        {/* Actions */}
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={handleAudioCall}
            disabled={!canCall}
            accessibilityLabel="Start audio call"
            className={`h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 ${
              !canCall ? "opacity-40" : ""
            }`}
          >
            <Phone size={16} color="#e4e4e7" />
          </Pressable>

          <Pressable
            onPress={handleVideoCall}
            disabled={!canCall}
            accessibilityLabel="Start video call"
            className={`h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 ${
              !canCall ? "opacity-40" : ""
            }`}
          >
            <Video size={16} color="#e4e4e7" />
          </Pressable>

          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityLabel="More options"
            className="h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5"
          >
            <MoreVertical size={16} color="#d4d4d8" />
          </Pressable>
        </View>
      </View>

      {/* Header More Options Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          onPress={() => setMenuOpen(false)}
          className="flex-1 items-end justify-start bg-black/50 pr-4 pt-20"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-64 rounded-2xl border border-white/10 bg-[#161015] p-2"
          >
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                setCheckerOpen(true);
              }}
              className="flex-row items-center justify-between gap-2 rounded-xl px-3 py-2.5"
            >
              <View className="flex-row items-center gap-2">
                {e2ee.status === "unsupported" ? (
                  <ShieldAlert size={16} color="#ff6b81" />
                ) : (
                  <ShieldCheck size={16} color="#34d399" />
                )}
                <Text className="text-xs font-medium text-white">
                  E2E Encryption Checker
                </Text>
              </View>

              <View
                className={`rounded-full border px-2 py-0.5 ${e2eeBadgeClass}`}
              >
                <Text
                  className={`text-[10px] font-semibold ${e2eeBadgeTextClass}`}
                >
                  {e2eeBadgeLabel}
                </Text>
              </View>
            </Pressable>

            <View className="my-1 h-px bg-white/10" />

            <View className="px-3 py-1.5">
              <Text className="text-[11px] text-zinc-400">
                Socket: {connected ? "Connected" : "Disconnected"}
              </Text>
            </View>

            {onBack && (
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  onBack();
                }}
                className="rounded-xl px-3 py-2"
              >
                <Text className="text-xs text-zinc-200">
                  Close conversation
                </Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Call status banners */}
      {isConnecting && (
        <View className="z-10 border-b border-white/10 bg-[#E51937]/15 px-4 py-2">
          <Text className="text-center text-xs font-medium text-white">
            Connecting call with {conversationName}...
          </Text>
        </View>
      )}

      {callError ? (
        <View className="z-10 border-b border-[#E51937]/30 bg-[#E51937]/15 px-4 py-2">
          <Text className="text-center text-xs text-[#ff8da0]">
            {callError}
          </Text>
        </View>
      ) : null}

      {/* Messages */}
      <View className="relative z-10 flex-1">
        {loading ? (
          <View className="gap-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <View
                key={i}
                className={`flex-row ${i % 2 === 0 ? "justify-start" : "justify-end"}`}
              >
                <View className="h-10 w-48 rounded-2xl bg-white/10" />
              </View>
            ))}
          </View>
        ) : error ? (
          <View className="m-5 rounded-xl border border-[#E51937]/35 bg-[#E51937]/10 p-3">
            <Text className="text-center text-xs text-[#ff8da0]">{error}</Text>
          </View>
        ) : e2ee.visibleMessages.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <View className="mb-3 h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5">
              <MessageCircle size={20} color="#a1a1aa" />
            </View>
            <Text className="text-sm font-medium text-zinc-300">
              No messages yet
            </Text>
            <Text className="mt-1 max-w-xs text-center text-xs text-zinc-500">
              Messages, photos, and videos in this chat are protected with
              end-to-end encryption.
            </Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={e2ee.visibleMessages}
            keyExtractor={(item) => item.raw.id}
            onScroll={handleScroll}
            scrollEventThrottle={100}
            contentContainerClassName="gap-3 px-4 py-5"
            renderItem={({ item }) => (
              <MessageItem
                entry={item}
                currentUserId={user.id}
                onSeen={markSeen}
              />
            )}
          />
        )}

        {newMessageCount > 0 && (
          <View className="absolute bottom-4 inset-x-0 z-20 items-center">
            <Pressable
              onPress={scrollToBottom}
              className="rounded-full bg-[#E51937] px-4 py-1.5"
            >
              <Text className="text-xs font-semibold text-white">
                {newMessageCount === 1
                  ? "1 new message"
                  : `${newMessageCount} new messages`}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Composer */}
      <MessageInput
        connected={connected}
        e2eeReady={e2ee.isReady}
        e2eeStatus={e2ee.status}
        peerName={conversationName}
        onSendText={e2ee.sendEncryptedText}
        onSendEncryptedMedia={e2ee.sendEncryptedMedia}
        onOpenE2EEChecker={() => setCheckerOpen(true)}
      />

      {/* E2E Encryption Checker Modal */}
      <E2EECheckerDialog
        open={checkerOpen}
        onClose={() => setCheckerOpen(false)}
        conversationName={conversationName}
        cryptoSupported={e2ee.cryptoSupported}
        status={e2ee.status}
        isReady={e2ee.isReady}
        publishingKey={e2ee.publishingKey}
        connected={connected}
        e2eeError={e2ee.e2eeError}
        myKeyId={e2ee.myKeyId}
        peerKeyId={e2ee.peerKeyId}
        audit={e2ee.audit}
        onRepublishKey={e2ee.republishKey}
        onRotateKey={e2ee.rotateKeyAndRepublish}
        onRunSelfTest={e2ee.runSelfTest}
      />
    </KeyboardAvoidingView>
  );
}
