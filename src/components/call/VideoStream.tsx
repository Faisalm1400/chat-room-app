import React, { useEffect, useRef } from "react";
import { Platform, Text, View } from "react-native";
import { Video } from "lucide-react-native";

interface VideoStreamProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  className?: string;
  fit?: "cover" | "contain";
}

export function VideoStream({
  stream,
  muted = false,
  mirror = false,
  className = "",
  fit = "contain",
}: VideoStreamProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = stream;
    video.muted = muted;

    if (stream) {
      const playPromise = video.play();
      if (playPromise) {
        playPromise.catch((error) => {
          console.warn("[VIDEO] Playback blocked or failed:", error);
        });
      }
    }

    return () => {
      video.srcObject = null;
    };
  }, [stream, muted]);

  if (Platform.OS === "web") {
    return (
      <View className={`h-full w-full overflow-hidden ${className}`}>
        {React.createElement("video", {
          ref: videoRef,
          autoPlay: true,
          playsInline: true,
          muted,
          style: {
            width: "100%",
            height: "100%",
            objectFit: fit,
            transform: mirror ? "scaleX(-1)" : undefined,
          },
        })}
      </View>
    );
  }

  return (
    <View
      className={`h-full w-full items-center justify-center bg-[#0b070c] ${className}`}
    >
      <Video size={28} color="#a1a1aa" />
      <Text className="mt-2 text-xs text-zinc-400">
        {stream ? "Live Video Stream" : "No video stream"}
      </Text>
    </View>
  );
}
