import { useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  Film,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Send,
  ShieldCheck,
  Smile,
  X,
} from "lucide-react-native";

import type { E2EEStatus } from "@/hooks/useConversationE2EE";
import type { E2EEEncryptedMediaMeta } from "@/lib/e2ee";
import {
  formatFileSize,
  uploadEncryptedChatAttachment,
  type NativeMediaFile,
} from "@/lib/media";

const QUICK_EMOJIS = [
  "😀",
  "😂",
  "😊",
  "😍",
  "🔥",
  "👍",
  "❤️",
  "🎉",
  "🙌",
  "😎",
  "🤔",
  "👋",
];

interface SelectedAttachment {
  file: NativeMediaFile;
  kind: "image" | "video";
  previewUrl: string;
}

interface MessageInputProps {
  connected: boolean;
  e2eeReady: boolean;
  e2eeStatus: E2EEStatus;
  peerName: string;
  onSendText: (content: string) => Promise<unknown>;
  onSendEncryptedMedia: (
    media: E2EEEncryptedMediaMeta,
    caption?: string,
  ) => Promise<unknown>;
  onOpenE2EEChecker: () => void;
}

export function MessageInput({
  connected,
  e2eeReady,
  e2eeStatus,
  peerName,
  onSendText,
  onSendEncryptedMedia,
  onOpenE2EEChecker,
}: MessageInputProps) {
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachment, setAttachment] = useState<SelectedAttachment | null>(null);

  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null);

  const handlePickMedia = async (imagesOnly: boolean) => {
    try {
      setUploadError(null);
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setUploadError(
          "Photo library permission is required to attach media.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: imagesOnly ? ["images"] : ["images", "videos"],
        quality: 1,
        base64: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const isVideo =
        asset.type === "video" ||
        (asset.mimeType?.startsWith("video/") ?? false);
      const kind: "image" | "video" = isVideo ? "video" : "image";
      const mimeType =
        asset.mimeType || (isVideo ? "video/mp4" : "image/jpeg");
      const fileName =
        asset.fileName ||
        (isVideo ? "video-attachment.mp4" : "photo-attachment.jpg");

      const nativeFile: NativeMediaFile = {
        uri: asset.uri,
        name: fileName,
        type: mimeType,
        size: asset.fileSize ?? 0,
        base64: asset.base64 ?? undefined,
        file: asset.file,
      };

      setAttachment({
        file: nativeFile,
        kind,
        previewUrl: asset.uri,
      });
      inputRef.current?.focus();
    } catch (error) {
      console.error("Failed to pick media:", error);
      setUploadError(
        error instanceof Error ? error.message : "Could not open media picker.",
      );
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    setUploadProgress(null);
    setUploadError(null);
  };

  const handleSubmit = async () => {
    const caption = value.trim();
    if ((!caption && !attachment) || sending || !connected || !e2eeReady) {
      return;
    }

    try {
      setSending(true);
      setUploadError(null);

      if (attachment) {
        setUploadProgress(0);
        const encryptedMedia = await uploadEncryptedChatAttachment(
          attachment.file,
          (pct) => {
            setUploadProgress(pct);
          },
        );
        await onSendEncryptedMedia(encryptedMedia, caption);
      } else {
        await onSendText(caption);
      }

      setValue("");
      setAttachment(null);
      setUploadProgress(null);
      setEmojiOpen(false);
    } catch (error) {
      console.error("Failed to send encrypted message:", error);
      setUploadProgress(null);
      setUploadError(
        error instanceof Error
          ? error.message
          : "Failed to encrypt and send message.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setValue((prev) => `${prev}${emoji}`);
    setEmojiOpen(false);
    inputRef.current?.focus();
  };

  const inputDisabled = !connected || !e2eeReady || sending;
  const canSend =
    connected &&
    e2eeReady &&
    !sending &&
    (value.trim().length > 0 || attachment !== null);

  return (
    <View className="z-10 border-t border-white/10 bg-[#0a070a] px-4 py-3">
      {/* Awaiting peer key / E2EE status notice */}
      {!e2eeReady && (
        <View className="mb-2.5 flex-row items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2">
          <View className="flex-1 flex-row items-center gap-2">
            <Lock size={14} color="#fde68a" />
            <Text className="flex-1 text-xs text-amber-200">
              {e2eeStatus === "unsupported"
                ? "E2E encryption engine is unavailable on this device."
                : e2eeStatus === "initializing"
                  ? "Initializing end-to-end encryption keys..."
                  : `Waiting for ${peerName} to open this chat to finish E2E key exchange.`}
            </Text>
          </View>

          <Pressable
            onPress={onOpenE2EEChecker}
            className="flex-row items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-400/15 px-2.5 py-1"
          >
            <ShieldCheck size={12} color="#fef3c7" />
            <Text className="text-[11px] font-medium text-amber-100">
              Check E2E
            </Text>
          </Pressable>
        </View>
      )}

      {/* Upload / encryption error banner */}
      {uploadError ? (
        <View className="mb-2.5 flex-row items-center justify-between gap-2 rounded-xl border border-[#E51937]/40 bg-[#E51937]/15 px-3.5 py-2">
          <Text className="flex-1 text-xs text-[#ff8da0]">{uploadError}</Text>
          <Pressable
            onPress={() => setUploadError(null)}
            accessibilityLabel="Dismiss error"
            className="p-0.5"
          >
            <X size={14} color="#ff8da0" />
          </Pressable>
        </View>
      ) : null}

      {/* Pre-send Attachment Preview */}
      {attachment && (
        <View className="mb-2.5 flex-row items-center gap-3 rounded-2xl border border-white/10 bg-[#140d12] p-2.5">
          <View className="h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black">
            {attachment.kind === "image" ? (
              <Image
                source={{ uri: attachment.previewUrl }}
                style={{ width: 56, height: 56 }}
                resizeMode="cover"
              />
            ) : (
              <Film size={22} color="#ff8da0" />
            )}
          </View>

          <View className="min-w-0 flex-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-row items-center gap-1 rounded-md bg-[#E51937]/20 px-2 py-0.5">
                {attachment.kind === "image" ? (
                  <ImageIcon size={12} color="#ff8da0" />
                ) : (
                  <Film size={12} color="#ff8da0" />
                )}
                <Text className="text-[10px] font-medium text-[#ff8da0]">
                  {attachment.kind === "image" ? "E2E Photo" : "E2E Video"}
                </Text>
              </View>

              <View className="flex-row items-center gap-1">
                <Lock size={10} color="#34d399" />
                <Text className="text-[10px] text-emerald-400">
                  AES-256-GCM
                </Text>
              </View>

              {attachment.file.size > 0 && (
                <Text className="text-[11px] text-zinc-400">
                  {formatFileSize(attachment.file.size)}
                </Text>
              )}
            </View>

            <Text
              numberOfLines={1}
              className="mt-1 text-xs font-medium text-zinc-200"
            >
              {attachment.file.name}
            </Text>

            {uploadProgress !== null && (
              <View className="mt-1.5 flex-row items-center gap-2">
                <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <View
                    className="h-full rounded-full bg-[#E51937]"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </View>
                <Text className="text-[10px] font-medium text-zinc-300">
                  {uploadProgress < 15
                    ? "Encrypting..."
                    : `${uploadProgress}%`}
                </Text>
              </View>
            )}
          </View>

          <Pressable
            onPress={clearAttachment}
            disabled={sending}
            accessibilityLabel="Remove attachment"
            className={`h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 ${
              sending ? "opacity-40" : ""
            }`}
          >
            <X size={16} color="#d4d4d8" />
          </Pressable>
        </View>
      )}

      {/* Emoji Popover */}
      {emojiOpen && (
        <View className="mb-2 flex-row flex-wrap gap-1 rounded-2xl border border-white/10 bg-[#161015] p-2">
          {QUICK_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => handleInsertEmoji(emoji)}
              className="h-9 w-9 items-center justify-center rounded-lg"
            >
              <Text className="text-lg">{emoji}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Input Row */}
      <View className="flex-row items-center gap-2.5">
        <View className="flex-1 flex-row items-center gap-1 rounded-full border border-white/10 bg-white/5 py-1 pl-2 pr-3">
          {/* Attach photo or video */}
          <Pressable
            onPress={() => void handlePickMedia(false)}
            disabled={inputDisabled}
            accessibilityLabel="Attach encrypted photo or video"
            className={`h-8 w-8 items-center justify-center rounded-full ${
              inputDisabled ? "opacity-40" : ""
            }`}
          >
            <Paperclip size={18} color="#a1a1aa" />
          </Pressable>

          {/* Quick photo picker */}
          <Pressable
            onPress={() => void handlePickMedia(true)}
            disabled={inputDisabled}
            accessibilityLabel="Send encrypted photo"
            className={`h-8 w-8 items-center justify-center rounded-full ${
              inputDisabled ? "opacity-40" : ""
            }`}
          >
            <ImageIcon size={18} color="#a1a1aa" />
          </Pressable>

          {/* Emoji picker */}
          <Pressable
            onPress={() => setEmojiOpen((open) => !open)}
            disabled={inputDisabled}
            accessibilityLabel="Insert emoji"
            className={`h-8 w-8 items-center justify-center rounded-full ${
              inputDisabled ? "opacity-40" : ""
            }`}
          >
            <Smile size={18} color="#a1a1aa" />
          </Pressable>

          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={() => void handleSubmit()}
            returnKeyType="send"
            placeholder={
              !connected
                ? "Connecting to chat..."
                : !e2eeReady
                  ? "Awaiting E2E key exchange..."
                  : attachment
                    ? "Add an encrypted caption..."
                    : "Type an encrypted message..."
            }
            placeholderTextColor="#71717a"
            editable={!inputDisabled}
            className={`ml-1 h-9 flex-1 text-sm text-white ${
              inputDisabled ? "opacity-50" : ""
            }`}
          />
        </View>

        <Pressable
          onPress={() => void handleSubmit()}
          disabled={!canSend}
          accessibilityLabel="Send message"
          className={`h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E51937] ${
            !canSend ? "opacity-40" : ""
          }`}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Send size={18} color="#ffffff" />
          )}
        </Pressable>
      </View>
    </View>
  );
}
