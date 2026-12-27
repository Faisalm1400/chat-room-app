import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Lock,
  ShieldAlert,
  X,
} from "lucide-react-native";

import type { DecryptedChatMessage } from "@/hooks/useConversationE2EE";
import type { E2EEEncryptedMediaMeta } from "@/lib/e2ee";
import {
  downloadMediaToDevice,
  fetchAndDecryptMediaUri,
  parseMessageMedia,
} from "@/lib/media";

interface MessageItemProps {
  entry: DecryptedChatMessage;
  currentUserId: string;
  onSeen: (messageId: string) => Promise<boolean>;
}

function formatMessageTime(isoDate?: string): string {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function useMediaDownload() {
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);

  const download = async (
    key: string,
    options: {
      uri: string;
      mediaType: "image" | "video";
      fileName?: string;
      mimeType?: string;
    },
  ) => {
    if (downloadingKey) return;

    try {
      setDownloadingKey(key);
      const result = await downloadMediaToDevice(options);
      setDownloadedKey(key);
      setTimeout(() => {
        setDownloadedKey((current) => (current === key ? null : current));
      }, 2500);

      if (Platform.OS !== "web" && result.method === "gallery") {
        Alert.alert("Saved", result.message);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not download media.";
      if (Platform.OS !== "web") {
        Alert.alert("Download Failed", msg);
      } else {
        console.error("Download failed:", msg);
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  return { downloadingKey, downloadedKey, download };
}

function ChatVideoPlayer({
  uri,
  width,
  fileName,
  mimeType,
  isDownloading,
  isDownloaded,
  onDownload,
}: {
  uri: string;
  width: number;
  fileName?: string;
  mimeType?: string;
  isDownloading: boolean;
  isDownloaded: boolean;
  onDownload: () => void;
}) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
  });

  return (
    <View className="overflow-hidden rounded-xl bg-black" style={{ width }}>
      <View style={{ width, height: 220 }}>
        <VideoView
          player={player}
          style={{ width: "100%", height: "100%" }}
          nativeControls
          contentFit="contain"
        />
      </View>

      <View className="flex-row items-center justify-between border-t border-white/10 bg-black/75 px-3 py-2">
        <Text
          numberOfLines={1}
          className="mr-2 flex-1 text-[11px] text-zinc-300"
        >
          {fileName || (mimeType ? `Video (${mimeType})` : "Video")}
        </Text>

        <Pressable
          onPress={onDownload}
          disabled={isDownloading}
          accessibilityLabel="Download video"
          className="flex-row items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1"
        >
          {isDownloading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : isDownloaded ? (
            <Check size={13} color="#34d399" />
          ) : (
            <Download size={13} color="#ffffff" />
          )}
          <Text
            className={`text-[11px] font-medium ${
              isDownloaded ? "text-emerald-300" : "text-white"
            }`}
          >
            {isDownloading ? "Saving..." : isDownloaded ? "Saved" : "Download"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function EncryptedMediaView({
  meta,
  mediaWidth,
  onOpenLightbox,
  downloadingKey,
  downloadedKey,
  onDownload,
}: {
  meta: E2EEEncryptedMediaMeta;
  mediaWidth: number;
  onOpenLightbox: (
    mediaUri: string,
    fileName: string,
    mimeType?: string,
  ) => void;
  downloadingKey: string | null;
  downloadedKey: string | null;
  onDownload: (
    key: string,
    options: {
      uri: string;
      mediaType: "image" | "video";
      fileName?: string;
      mimeType?: string;
    },
  ) => void;
}) {
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const {
    mediaType,
    url,
    chunkUrls,
    fileKey,
    iv,
    sha256,
    mimeType,
    fileName,
    size,
    container,
  } = meta;

  const chunkUrlsKey = chunkUrls ? chunkUrls.join("|") : "";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const uri = await fetchAndDecryptMediaUri({
          mediaType,
          url,
          chunkUrls: chunkUrlsKey ? chunkUrlsKey.split("|") : undefined,
          fileKey,
          iv,
          sha256,
          mimeType,
          fileName,
          size,
          container,
        });
        if (cancelled) return;
        setMediaUri(uri);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not decrypt media attachment.",
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [
    mediaType,
    url,
    chunkUrlsKey,
    fileKey,
    iv,
    sha256,
    mimeType,
    fileName,
    size,
    container,
  ]);

  if (loading) {
    return (
      <View
        className="items-center justify-center gap-2 rounded-xl bg-black/30 px-4"
        style={{ width: mediaWidth, height: 160 }}
      >
        <ActivityIndicator size="small" color="#ffffff" />
        <Text className="text-center text-xs text-white/80">
          Decrypting {meta.mediaType === "image" ? "photo" : "video"}...
        </Text>
      </View>
    );
  }

  if (error || !mediaUri) {
    return (
      <View className="flex-row items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2.5">
        <ShieldAlert size={16} color="#fcd34d" />
        <Text className="flex-1 text-xs text-white/85">
          {error ?? "Unable to decrypt media."}
        </Text>
      </View>
    );
  }

  const downloadKey = `enc:${meta.sha256}`;
  const isDownloading = downloadingKey === downloadKey;
  const isDownloaded = downloadedKey === downloadKey;

  if (meta.mediaType === "image") {
    return (
      <View className="relative overflow-hidden rounded-xl bg-black/30">
        <Pressable
          onPress={() => onOpenLightbox(mediaUri, meta.fileName, meta.mimeType)}
        >
          <Image
            source={{ uri: mediaUri }}
            style={{ width: mediaWidth, height: 220, borderRadius: 12 }}
            resizeMode="cover"
            onError={() => setError("Unable to render decrypted photo.")}
          />
        </Pressable>

        <Pressable
          onPress={() =>
            onDownload(downloadKey, {
              uri: mediaUri,
              mediaType: "image",
              fileName: meta.fileName,
              mimeType: meta.mimeType,
            })
          }
          disabled={isDownloading}
          accessibilityLabel="Download decrypted photo"
          className="absolute bottom-2 right-2 h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/70"
        >
          {isDownloading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : isDownloaded ? (
            <Check size={15} color="#34d399" />
          ) : (
            <Download size={15} color="#ffffff" />
          )}
        </Pressable>
      </View>
    );
  }

  return (
    <ChatVideoPlayer
      uri={mediaUri}
      width={mediaWidth}
      fileName={meta.fileName}
      mimeType={meta.mimeType}
      isDownloading={isDownloading}
      isDownloaded={isDownloaded}
      onDownload={() =>
        onDownload(downloadKey, {
          uri: mediaUri,
          mediaType: "video",
          fileName: meta.fileName,
          mimeType: meta.mimeType,
        })
      }
    />
  );
}

export function MessageItem({
  entry,
  currentUserId,
  onSeen,
}: MessageItemProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { raw: message, isEncrypted, decryptedPayload, decryptionError } =
    entry;

  const markedRef = useRef(false);
  const { downloadingKey, downloadedKey, download } = useMediaDownload();
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    fileName?: string;
    mimeType?: string;
    isExternal?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!currentUserId || message.senderId === currentUserId) {
      return;
    }

    if (markedRef.current) {
      return;
    }

    markedRef.current = true;
    void onSeen(message.id).catch(() => {
      markedRef.current = false;
    });
  }, [message.id, message.senderId, currentUserId, onSeen]);

  const legacyParsed = useMemo(
    () =>
      isEncrypted
        ? { images: [], videos: [], text: "" }
        : parseMessageMedia(message.content),
    [isEncrypted, message.content],
  );

  const isMine = message.senderId === currentUserId;
  const timeLabel = formatMessageTime(message.createdAt);
  const isRead = Boolean(message.allMembersRead || message.read);

  const hasEncryptedMedia = Boolean(isEncrypted && decryptedPayload?.media);
  const hasLegacyMedia =
    !isEncrypted &&
    (legacyParsed.images.length > 0 || legacyParsed.videos.length > 0);
  const hasMedia = hasEncryptedMedia || hasLegacyMedia;

  const mediaWidth = Math.max(
    180,
    Math.min(260, Math.floor(windowWidth * 0.65)),
  );

  const lightboxKey = lightboxImage ? `lightbox:${lightboxImage.url}` : "";

  return (
    <>
      <View
        className={`w-full flex-row ${isMine ? "justify-end" : "justify-start"}`}
      >
        <View
          className={`max-w-[82%] overflow-hidden rounded-2xl ${
            hasMedia ? "p-2" : "px-4 py-2.5"
          } ${
            isMine
              ? "rounded-br-sm bg-[#E51937]"
              : "rounded-bl-sm border border-white/10 bg-white/10"
          }`}
        >
          {/* Encrypted message body */}
          {isEncrypted ? (
            decryptionError ? (
              <View className="flex-row items-center gap-2">
                <ShieldAlert size={16} color="#fde68a" />
                <Text className="flex-1 text-xs text-white/90">
                  {decryptionError}
                </Text>
              </View>
            ) : !decryptedPayload ? (
              <View className="flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#ffffff" />
                <Text className="text-xs text-white/80">
                  Decrypting message...
                </Text>
              </View>
            ) : (
              <>
                {decryptedPayload.media && (
                  <EncryptedMediaView
                    meta={decryptedPayload.media}
                    mediaWidth={mediaWidth}
                    downloadingKey={downloadingKey}
                    downloadedKey={downloadedKey}
                    onDownload={(key, opts) => void download(key, opts)}
                    onOpenLightbox={(url, fileName, mimeType) =>
                      setLightboxImage({
                        url,
                        fileName,
                        mimeType,
                        isExternal: false,
                      })
                    }
                  />
                )}

                {decryptedPayload.text ? (
                  <Text
                    className={`text-sm leading-relaxed ${
                      isMine ? "text-white" : "text-zinc-100"
                    } ${hasMedia ? "px-2 pt-2" : ""}`}
                  >
                    {decryptedPayload.text}
                  </Text>
                ) : null}
              </>
            )
          ) : (
            /* Legacy unencrypted message rendering */
            <>
              {legacyParsed.images.length > 0 && (
                <View className="gap-1.5">
                  {legacyParsed.images.map((url) => {
                    const dlKey = `legacy-img:${url}`;
                    const isDownloading = downloadingKey === dlKey;
                    const isDownloaded = downloadedKey === dlKey;

                    return (
                      <View
                        key={url}
                        className="relative overflow-hidden rounded-xl bg-black/30"
                      >
                        <Pressable
                          onPress={() =>
                            setLightboxImage({ url, isExternal: true })
                          }
                        >
                          <Image
                            source={{ uri: url }}
                            style={{
                              width: mediaWidth,
                              height: 220,
                              borderRadius: 12,
                            }}
                            resizeMode="cover"
                          />
                        </Pressable>

                        <Pressable
                          onPress={() =>
                            void download(dlKey, {
                              uri: url,
                              mediaType: "image",
                            })
                          }
                          disabled={isDownloading}
                          accessibilityLabel="Download photo"
                          className="absolute bottom-2 right-2 h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/70"
                        >
                          {isDownloading ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                          ) : isDownloaded ? (
                            <Check size={15} color="#34d399" />
                          ) : (
                            <Download size={15} color="#ffffff" />
                          )}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              {legacyParsed.videos.length > 0 && (
                <View
                  className={`gap-1.5 ${
                    legacyParsed.images.length > 0 ? "mt-1.5" : ""
                  }`}
                >
                  {legacyParsed.videos.map((url) => {
                    const dlKey = `legacy-vid:${url}`;
                    return (
                      <ChatVideoPlayer
                        key={url}
                        uri={url}
                        width={mediaWidth}
                        isDownloading={downloadingKey === dlKey}
                        isDownloaded={downloadedKey === dlKey}
                        onDownload={() =>
                          void download(dlKey, {
                            uri: url,
                            mediaType: "video",
                          })
                        }
                      />
                    );
                  })}
                </View>
              )}

              {legacyParsed.text ? (
                <Text
                  className={`text-sm leading-relaxed ${
                    isMine ? "text-white" : "text-zinc-100"
                  } ${hasMedia ? "px-2 pt-2" : ""}`}
                >
                  {legacyParsed.text}
                </Text>
              ) : null}
            </>
          )}

          {/* Timestamp, E2E Lock & Read Status */}
          <View
            className={`mt-1 flex-row items-center justify-end gap-1 ${
              hasMedia ? "px-1.5 pb-0.5" : ""
            }`}
          >
            {isEncrypted && (
              <Lock
                size={10}
                color={isMine ? "rgba(255,255,255,0.75)" : "#a1a1aa"}
              />
            )}
            {timeLabel ? (
              <Text
                className={`text-[10px] ${
                  isMine ? "text-white/75" : "text-zinc-400"
                }`}
              >
                {timeLabel}
              </Text>
            ) : null}
            {isMine &&
              (isRead ? (
                <CheckCheck size={12} color="#ffffff" />
              ) : (
                <Check size={12} color="rgba(255,255,255,0.7)" />
              ))}
          </View>
        </View>
      </View>

      {/* Photo Lightbox Modal */}
      <Modal
        visible={Boolean(lightboxImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxImage(null)}
      >
        <SafeAreaView className="flex-1 bg-black/95">
          <Pressable
            onPress={() => setLightboxImage(null)}
            className="flex-1 items-center justify-center p-4"
          >
            {lightboxImage && (
              <Pressable
                onPress={(e) => e.stopPropagation()}
                className="w-full items-center"
              >
                <View className="mb-3 w-full flex-row items-center justify-between px-2">
                  <Text
                    numberOfLines={1}
                    className="flex-1 pr-3 text-xs font-medium text-zinc-300"
                  >
                    {lightboxImage.fileName || "Photo"}
                  </Text>

                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() =>
                        void download(lightboxKey, {
                          uri: lightboxImage.url,
                          mediaType: "image",
                          fileName: lightboxImage.fileName,
                          mimeType: lightboxImage.mimeType,
                        })
                      }
                      disabled={downloadingKey === lightboxKey}
                      accessibilityLabel="Download photo"
                      className="flex-row items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-2"
                    >
                      {downloadingKey === lightboxKey ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : downloadedKey === lightboxKey ? (
                        <Check size={15} color="#34d399" />
                      ) : (
                        <Download size={15} color="#ffffff" />
                      )}
                      <Text
                        className={`text-xs font-medium ${
                          downloadedKey === lightboxKey
                            ? "text-emerald-300"
                            : "text-white"
                        }`}
                      >
                        {downloadingKey === lightboxKey
                          ? "Saving..."
                          : downloadedKey === lightboxKey
                            ? "Saved"
                            : "Download"}
                      </Text>
                    </Pressable>

                    {lightboxImage.isExternal && (
                      <Pressable
                        onPress={() => void Linking.openURL(lightboxImage.url)}
                        accessibilityLabel="Open original"
                        className="h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10"
                      >
                        <ExternalLink size={16} color="#ffffff" />
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => setLightboxImage(null)}
                      accessibilityLabel="Close image preview"
                      className="h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10"
                    >
                      <X size={16} color="#ffffff" />
                    </Pressable>
                  </View>
                </View>

                <Image
                  source={{ uri: lightboxImage.url }}
                  style={{
                    width: Math.max(240, windowWidth - 32),
                    height: Math.max(260, Math.floor(windowHeight * 0.72)),
                    borderRadius: 16,
                  }}
                  resizeMode="contain"
                />
              </Pressable>
            )}
          </Pressable>
        </SafeAreaView>
      </Modal>
    </>
  );
}
