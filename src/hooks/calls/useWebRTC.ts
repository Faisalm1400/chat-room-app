"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseWebRTCOptions {
  callId: string | null;
  targetUserId: string;
  callType: "AUDIO" | "VIDEO";
  iceServers?: RTCIceServer[];
  sendOffer: (payload: {
    callId: string;
    targetUserId: string;
    offer?: RTCSessionDescriptionInit;
  }) => void;
  sendAnswer: (payload: {
    callId: string;
    targetUserId: string;
    answer?: RTCSessionDescriptionInit;
  }) => void;
  sendIceCandidate: (payload: {
    callId: string;
    targetUserId: string;
    candidate?: RTCIceCandidateInit;
  }) => void;
}

function normalizeIceUrls(
  raw: string | undefined,
  defaultScheme: "stun" | "turn",
): string[] {
  if (!raw) return [];

  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) =>
      /^(stuns?|turns?):/i.test(entry) ? entry : `${defaultScheme}:${entry}`,
    );
}

export function getDefaultIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [];

  const stunUrls = normalizeIceUrls(
    process.env.EXPO_PUBLIC_STUN_URL ?? process.env.NEXT_PUBLIC_STUN_URL,
    "stun",
  );
  if (stunUrls.length > 0) {
    servers.push({ urls: stunUrls });
  } else {
    servers.push({ urls: "stun:stun.l.google.com:19302" });
  }

  const turnUrls = normalizeIceUrls(
    process.env.EXPO_PUBLIC_TURN_URL ?? process.env.NEXT_PUBLIC_TURN_URL,
    "turn",
  );
  const turnUsername = (
    process.env.EXPO_PUBLIC_TURN_USERNAME ??
    process.env.NEXT_PUBLIC_TURN_USERNAME
  )?.trim();
  const turnCredential = (
    process.env.EXPO_PUBLIC_TURN_CREDENTIAL ??
    process.env.NEXT_PUBLIC_TURN_CREDENTIAL
  )?.trim();

  if (turnUrls.length > 0) {
    const turnServer: RTCIceServer = { urls: turnUrls };
    if (turnUsername) turnServer.username = turnUsername;
    if (turnCredential) turnServer.credential = turnCredential;
    servers.push(turnServer);
  }

  return servers;
}

class MediaSessionAbortedError extends Error {
  constructor() {
    super("WebRTC session aborted");
    this.name = "MediaSessionAbortedError";
  }
}

function formatMediaError(error: unknown): string {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return "Microphone or camera permission was denied.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "No microphone or camera device was found.";
      case "NotReadableError":
      case "TrackStartError":
        return "Microphone or camera is already in use by another application.";
      case "OverconstrainedError":
        return "Requested media constraints are not supported by your device.";
      default:
        return error.message || "Could not access media devices.";
    }
  }

  return error instanceof Error ? error.message : "Unknown media error";
}

export function useWebRTC({
  callId,
  targetUserId,
  callType,
  iceServers,
  sendOffer,
  sendAnswer,
  sendIceCandidate,
}: UseWebRTCOptions) {
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localStreamPromiseRef = useRef<Promise<MediaStream> | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const sessionIdRef = useRef(0);
  const cameraFacingModeRef = useRef<"user" | "environment">("user");
  const switchingCameraRef = useRef(false);

  const callIdRef = useRef(callId);
  const targetUserIdRef = useRef(targetUserId);
  const callTypeRef = useRef(callType);
  const iceServersRef = useRef(iceServers);
  const callbacksRef = useRef({
    sendOffer,
    sendAnswer,
    sendIceCandidate,
  });

  useEffect(() => {
    callIdRef.current = callId;
    targetUserIdRef.current = targetUserId;
    callTypeRef.current = callType;
    iceServersRef.current = iceServers;
    callbacksRef.current = {
      sendOffer,
      sendAnswer,
      sendIceCandidate,
    };
  }, [
    callId,
    targetUserId,
    callType,
    iceServers,
    sendOffer,
    sendAnswer,
    sendIceCandidate,
  ]);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isCameraEnabled, setIsCameraEnabled] = useState(callType === "VIDEO");
  const [cameraFacingMode, setCameraFacingMode] = useState<
    "user" | "environment"
  >("user");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [connectionState, setConnectionState] =
    useState<RTCPeerConnectionState>("new");
  const [iceConnectionState, setIceConnectionState] =
    useState<RTCIceConnectionState>("new");

  const effectiveIsCameraEnabled = localStream
    ? isCameraEnabled
    : callType === "VIDEO";

  const startLocalStream = useCallback(async () => {
    if (localStreamRef.current) {
      return localStreamRef.current;
    }

    if (localStreamPromiseRef.current) {
      return localStreamPromiseRef.current;
    }

    const activeSessionId = sessionIdRef.current;
    const requestedVideo = callTypeRef.current === "VIDEO";

    let streamPromise: Promise<MediaStream> | null = null;

    streamPromise = (async () => {
      try {
        setMediaError(null);

        if (
          typeof navigator === "undefined" ||
          !navigator.mediaDevices?.getUserMedia
        ) {
          throw new Error(
            "Camera and microphone access is not supported in this browser.",
          );
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: requestedVideo
              ? { facingMode: cameraFacingModeRef.current }
              : false,
          });
        } catch (err) {
          if (requestedVideo) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: true,
            });
          } else {
            throw err;
          }
        }

        // Stop tracks immediately if the call was cleaned up while awaiting permissions.
        if (sessionIdRef.current !== activeSessionId) {
          stream.getTracks().forEach((track) => track.stop());
          throw new MediaSessionAbortedError();
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsMicEnabled(
          stream.getAudioTracks().some((track) => track.enabled),
        );
        setIsCameraEnabled(
          requestedVideo &&
            stream.getVideoTracks().some((track) => track.enabled),
        );

        return stream;
      } catch (error) {
        if (error instanceof MediaSessionAbortedError) {
          throw error;
        }

        console.error("[WEBRTC] Camera/microphone error:", error);
        setMediaError(formatMediaError(error));
        throw error;
      } finally {
        if (localStreamPromiseRef.current === streamPromise) {
          localStreamPromiseRef.current = null;
        }
      }
    })();

    localStreamPromiseRef.current = streamPromise;
    return streamPromise;
  }, []);

  const createPeerConnection = useCallback(() => {
    if (peerRef.current && peerRef.current.signalingState !== "closed") {
      return peerRef.current;
    }

    if (typeof RTCPeerConnection === "undefined") {
      throw new Error(
        "WebRTC is not available in this runtime. Use a custom Expo dev client with react-native-webrtc or run on Expo Web.",
      );
    }

    const peer = new RTCPeerConnection({
      iceServers: iceServersRef.current ?? getDefaultIceServers(),
    });

    peer.onicecandidate = (event) => {
      const activeCallId = callIdRef.current;
      const activeTargetUserId = targetUserIdRef.current;

      if (!event.candidate || !activeCallId || !activeTargetUserId) return;

      callbacksRef.current.sendIceCandidate({
        callId: activeCallId,
        targetUserId: activeTargetUserId,
        candidate: event.candidate.toJSON(),
      });
    };

    peer.ontrack = (event) => {
      const [stream] = event.streams;

      if (stream) {
        setRemoteStream(stream);
        return;
      }

      if (event.track) {
        setRemoteStream((prev) => {
          const next = prev
            ? new MediaStream(prev.getTracks())
            : new MediaStream();

          if (!next.getTracks().some((track) => track.id === event.track.id)) {
            next.addTrack(event.track);
          }

          return next;
        });
      }
    };

    peer.onconnectionstatechange = () => {
      setConnectionState(peer.connectionState);

      if (peer.connectionState === "failed") {
        setMediaError("Connection failed. Please check your network.");
      }
    };

    peer.oniceconnectionstatechange = () => {
      setIceConnectionState(peer.iceConnectionState);
    };

    peerRef.current = peer;
    setConnectionState(peer.connectionState);
    setIceConnectionState(peer.iceConnectionState);

    return peer;
  }, []);

  const flushPendingIceCandidates = useCallback(async () => {
    const peer = peerRef.current;

    if (
      !peer ||
      peer.signalingState === "closed" ||
      !peer.remoteDescription
    ) {
      return;
    }

    while (pendingIceCandidatesRef.current.length > 0) {
      const candidate = pendingIceCandidatesRef.current.shift();

      if (!candidate) continue;

      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.error("[WEBRTC] Failed to add queued ICE candidate:", error);
      }
    }
  }, []);

  const addLocalTracks = useCallback(
    async (peer: RTCPeerConnection) => {
      const stream = localStreamRef.current ?? (await startLocalStream());

      if (peer.signalingState === "closed") {
        return;
      }

      const existingTracks = new Set(
        peer
          .getSenders()
          .map((sender) => sender.track)
          .filter((track): track is MediaStreamTrack => track !== null),
      );

      stream.getTracks().forEach((track) => {
        if (!existingTracks.has(track)) {
          peer.addTrack(track, stream);
        }
      });
    },
    [startLocalStream],
  );

  // Caller creates and sends the offer after the receiver accepts.
  const createOffer = useCallback(async () => {
    const activeCallId = callIdRef.current;
    const activeTargetUserId = targetUserIdRef.current;

    if (!activeCallId || !activeTargetUserId) return;

    const activeSessionId = sessionIdRef.current;

    try {
      const peer = createPeerConnection();

      if (peer.signalingState !== "stable" || peer.localDescription) {
        return;
      }

      await addLocalTracks(peer);

      if (
        sessionIdRef.current !== activeSessionId ||
        peer.signalingState !== "stable"
      ) {
        return;
      }

      const offer = await peer.createOffer();

      if (
        sessionIdRef.current !== activeSessionId ||
        peer.signalingState !== "stable"
      ) {
        return;
      }

      await peer.setLocalDescription(offer);

      if (sessionIdRef.current !== activeSessionId) {
        return;
      }

      callbacksRef.current.sendOffer({
        callId: activeCallId,
        targetUserId: activeTargetUserId,
        offer,
      });
    } catch (error) {
      if (error instanceof MediaSessionAbortedError) {
        return;
      }

      console.error("Could not create WebRTC offer:", error);
      setMediaError((prev) => prev ?? "Could not start the call.");
    }
  }, [createPeerConnection, addLocalTracks]);

  // Receiver handles the caller's offer and sends an answer.
  const handleOffer = useCallback(
    async (offer: RTCSessionDescriptionInit) => {
      const activeCallId = callIdRef.current;
      const activeTargetUserId = targetUserIdRef.current;

      if (!activeCallId || !activeTargetUserId) return;

      const activeSessionId = sessionIdRef.current;

      try {
        const peer = createPeerConnection();

        if (peer.signalingState !== "stable") {
          console.warn(
            "[WEBRTC] Ignoring offer in unexpected state:",
            peer.signalingState,
          );
          return;
        }

        await addLocalTracks(peer);

        const signalingStateAfterMedia =
          peer.signalingState as RTCSignalingState;
        if (
          sessionIdRef.current !== activeSessionId ||
          peerRef.current !== peer ||
          signalingStateAfterMedia === "closed"
        ) {
          return;
        }

        await peer.setRemoteDescription(new RTCSessionDescription(offer));

        if (
          sessionIdRef.current !== activeSessionId ||
          peerRef.current !== peer
        ) {
          return;
        }

        // Process ICE candidates received before the remote description.
        await flushPendingIceCandidates();

        const signalingStateBeforeAnswer =
          peer.signalingState as RTCSignalingState;
        if (
          sessionIdRef.current !== activeSessionId ||
          peerRef.current !== peer ||
          signalingStateBeforeAnswer !== "have-remote-offer"
        ) {
          return;
        }

        const answer = await peer.createAnswer();

        if (sessionIdRef.current !== activeSessionId) {
          return;
        }

        await peer.setLocalDescription(answer);

        if (sessionIdRef.current !== activeSessionId) {
          return;
        }

        callbacksRef.current.sendAnswer({
          callId: activeCallId,
          targetUserId: activeTargetUserId,
          answer,
        });
      } catch (error) {
        if (error instanceof MediaSessionAbortedError) {
          return;
        }

        console.error("[WEBRTC] Could not handle offer:", error);
        setMediaError(
          (prev) => prev ?? "Could not establish the call connection.",
        );
      }
    },
    [createPeerConnection, addLocalTracks, flushPendingIceCandidates],
  );

  const handleAnswer = useCallback(
    async (answer: RTCSessionDescriptionInit) => {
      const peer = peerRef.current;

      if (!peer || peer.signalingState !== "have-local-offer") {
        return;
      }

      const activeSessionId = sessionIdRef.current;

      try {
        await peer.setRemoteDescription(new RTCSessionDescription(answer));

        if (sessionIdRef.current !== activeSessionId) {
          return;
        }

        await flushPendingIceCandidates();
      } catch (error) {
        console.error("[WEBRTC] Could not handle answer:", error);
      }
    },
    [flushPendingIceCandidates],
  );

  const handleIceCandidate = useCallback(
    async (candidate: RTCIceCandidateInit) => {
      if (!candidate) return;

      const peer = peerRef.current;

      if (!peer || !peer.remoteDescription) {
        pendingIceCandidatesRef.current.push(candidate);
        return;
      }

      if (peer.signalingState === "closed") {
        return;
      }

      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.error("[WEBRTC] Could not add ICE candidate:", error);
      }
    },
    [],
  );

  const toggleMicrophone = useCallback(() => {
    const tracks = localStreamRef.current?.getAudioTracks();

    if (!tracks || tracks.length === 0) return;

    const nextEnabled = !tracks[0].enabled;
    tracks.forEach((track) => {
      track.enabled = nextEnabled;
    });

    setIsMicEnabled(nextEnabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const tracks = localStreamRef.current?.getVideoTracks();

    if (!tracks || tracks.length === 0) return;

    const nextEnabled = !tracks[0].enabled;
    tracks.forEach((track) => {
      track.enabled = nextEnabled;
    });

    setIsCameraEnabled(nextEnabled);
  }, []);

  const switchCamera = useCallback(async () => {
    if (
      callTypeRef.current !== "VIDEO" ||
      screenStreamRef.current ||
      switchingCameraRef.current
    ) {
      return;
    }

    const currentStream = localStreamRef.current;
    if (
      !currentStream ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    switchingCameraRef.current = true;
    const activeSessionId = sessionIdRef.current;
    const prevFacing = cameraFacingModeRef.current;
    const nextFacing: "user" | "environment" =
      prevFacing === "user" ? "environment" : "user";

    const oldVideoTracks = currentStream.getVideoTracks();
    const oldTrack = oldVideoTracks[0] ?? null;
    const wasEnabled = oldTrack ? oldTrack.enabled : true;
    const oldDeviceId = oldTrack?.getSettings?.().deviceId;

    const peer = peerRef.current;
    const videoSender =
      peer && peer.signalingState !== "closed"
        ? peer
            .getSenders()
            .find(
              (sender) =>
                sender.track === oldTrack || sender.track?.kind === "video",
            ) ?? null
        : null;

    try {
      setMediaError(null);

      // Release current camera hardware before requesting the other lens.
      oldVideoTracks.forEach((track) => track.stop());

      let nextVideoStream: MediaStream | null = null;
      let switched = false;

      try {
        nextVideoStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { exact: nextFacing } },
        });
        switched = true;
      } catch {
        // Fall back to cycling videoinput deviceIds (desktop multi-cam or devices without exact facingMode).
        try {
          const devices =
            await navigator.mediaDevices.enumerateDevices?.();
          const videoInputs = (devices ?? []).filter(
            (d) => d.kind === "videoinput",
          );
          if (videoInputs.length > 1) {
            const currentIndex = videoInputs.findIndex(
              (d) => d.deviceId && d.deviceId === oldDeviceId,
            );
            const nextDevice =
              videoInputs[(currentIndex + 1) % videoInputs.length];
            if (nextDevice?.deviceId) {
              nextVideoStream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { deviceId: { exact: nextDevice.deviceId } },
              });
              switched = true;
            }
          }
        } catch {
          // Ignore enumeration error and try non-exact facingMode below.
        }
      }

      if (!nextVideoStream) {
        try {
          nextVideoStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: nextFacing },
          });
          switched = true;
        } catch {
          // Restore previous camera so the call does not lose video.
          nextVideoStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: prevFacing },
          });
        }
      }

      if (sessionIdRef.current !== activeSessionId) {
        nextVideoStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const newVideoTrack = nextVideoStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        nextVideoStream.getTracks().forEach((track) => track.stop());
        return;
      }

      newVideoTrack.enabled = wasEnabled;

      if (videoSender && peer && peer.signalingState !== "closed") {
        await videoSender.replaceTrack(newVideoTrack);
      } else if (peer && peer.signalingState !== "closed") {
        peer.addTrack(newVideoTrack, currentStream);
      }

      const audioTracks = currentStream.getAudioTracks();
      const updatedStream = new MediaStream([...audioTracks, newVideoTrack]);
      localStreamRef.current = updatedStream;
      setLocalStream(updatedStream);
      setIsCameraEnabled(newVideoTrack.enabled);

      if (switched) {
        const reportedFacing = newVideoTrack.getSettings?.().facingMode;
        const resolvedFacing: "user" | "environment" =
          reportedFacing === "user" || reportedFacing === "environment"
            ? reportedFacing
            : nextFacing;
        cameraFacingModeRef.current = resolvedFacing;
        setCameraFacingMode(resolvedFacing);
      } else {
        setMediaError("No other camera available on this device.");
      }
    } catch (error) {
      console.error("[WEBRTC] Failed to switch camera:", error);
      setMediaError("Could not switch camera.");
    } finally {
      switchingCameraRef.current = false;
    }
  }, []);

  const stopScreenShare = useCallback(async () => {
    const activeScreenStream = screenStreamRef.current;
    screenStreamRef.current = null;

    if (activeScreenStream) {
      activeScreenStream.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
    }

    const peer = peerRef.current;
    const cameraTrack =
      cameraTrackRef.current ??
      localStreamRef.current?.getVideoTracks()[0] ??
      null;
    cameraTrackRef.current = null;

    if (peer && peer.signalingState !== "closed") {
      const videoSender = peer
        .getSenders()
        .find((sender) => sender.track?.kind === "video");

      if (videoSender && cameraTrack) {
        try {
          await videoSender.replaceTrack(cameraTrack);
        } catch (error) {
          console.error("[WEBRTC] Failed to restore camera track:", error);
        }
      }
    }

    if (localStreamRef.current) {
      setLocalStream(localStreamRef.current);
    }

    setIsScreenSharing(false);
  }, []);

  const startScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      setMediaError("Screen sharing is not supported in this browser.");
      return;
    }

    const peer = peerRef.current;
    if (!peer || peer.signalingState === "closed") {
      setMediaError("Wait for the call to connect before sharing your screen.");
      return;
    }

    const videoSender = peer
      .getSenders()
      .find((sender) => sender.track?.kind === "video");

    if (!videoSender) {
      setMediaError("Screen sharing is only available on video calls.");
      return;
    }

    const activeSessionId = sessionIdRef.current;

    try {
      setMediaError(null);
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const signalingStateAfterDisplay =
        peer.signalingState as RTCSignalingState;
      if (
        sessionIdRef.current !== activeSessionId ||
        peerRef.current !== peer ||
        signalingStateAfterDisplay === "closed"
      ) {
        screenStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) {
        screenStream.getTracks().forEach((track) => track.stop());
        return;
      }

      cameraTrackRef.current =
        localStreamRef.current?.getVideoTracks()[0] ?? videoSender.track ?? null;
      screenStreamRef.current = screenStream;

      await videoSender.replaceTrack(screenTrack);

      const audioTracks = localStreamRef.current?.getAudioTracks() ?? [];
      setLocalStream(new MediaStream([...audioTracks, screenTrack]));
      setIsScreenSharing(true);

      screenTrack.onended = () => {
        void stopScreenShare();
      };
    } catch (error) {
      if (
        typeof DOMException !== "undefined" &&
        error instanceof DOMException &&
        (error.name === "NotAllowedError" || error.name === "AbortError")
      ) {
        return;
      }

      console.error("[WEBRTC] Screen share error:", error);
      setMediaError("Could not start screen sharing.");
    }
  }, [stopScreenShare]);

  const toggleScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      void stopScreenShare();
    } else {
      void startScreenShare();
    }
  }, [startScreenShare, stopScreenShare]);

  const cleanup = useCallback(() => {
    sessionIdRef.current += 1;
    localStreamPromiseRef.current = null;

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      screenStreamRef.current = null;
    }
    cameraTrackRef.current = null;

    if (peerRef.current) {
      peerRef.current.onicecandidate = null;
      peerRef.current.ontrack = null;
      peerRef.current.onconnectionstatechange = null;
      peerRef.current.oniceconnectionstatechange = null;
      peerRef.current.close();
      peerRef.current = null;
    }

    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    pendingIceCandidatesRef.current = [];

    setLocalStream(null);
    setRemoteStream(null);
    setMediaError(null);
    setIsMicEnabled(true);
    setIsCameraEnabled(callTypeRef.current === "VIDEO");
    cameraFacingModeRef.current = "user";
    switchingCameraRef.current = false;
    setCameraFacingMode("user");
    setIsScreenSharing(false);
    setConnectionState("new");
    setIceConnectionState("new");
  }, []);

  useEffect(() => cleanup, [cleanup]);

  return {
    localStream,
    remoteStream,
    mediaError,
    connectionState,
    iceConnectionState,
    isMicEnabled,
    isCameraEnabled: effectiveIsCameraEnabled,
    cameraFacingMode,
    isScreenSharing,
    startLocalStream,
    createOffer,
    handleOffer,
    handleAnswer,
    handleIceCandidate,
    toggleMicrophone,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    stopScreenShare,
    cleanup,
  };
}
