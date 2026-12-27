import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, Text, View } from "react-native";
import { Camera } from "expo-camera";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { API_URL } from "@/lib/api";
import { getDefaultIceServers } from "@/hooks/calls/useWebRTC";

export type NativeWebRTCCommand =
  | { type: "create-offer" }
  | { type: "handle-offer"; offer: RTCSessionDescriptionInit }
  | { type: "handle-answer"; answer: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; candidate: RTCIceCandidateInit }
  | { type: "toggle-mic" }
  | { type: "toggle-camera" }
  | { type: "switch-camera" }
  | { type: "set-fit"; fit: "contain" | "cover" }
  | { type: "set-preview"; show: boolean; topOffset: number }
  | { type: "set-minimized"; minimized: boolean }
  | { type: "resume-media" }
  | { type: "cleanup" };

export interface NativeWebRTCStateUpdate {
  connectionState?: RTCPeerConnectionState;
  iceConnectionState?: RTCIceConnectionState;
  isMicEnabled?: boolean;
  isCameraEnabled?: boolean;
  cameraFacingMode?: "user" | "environment";
  hasRemoteVideo?: boolean;
  hasRemoteStream?: boolean;
  mediaError?: string | null;
}

export interface NativeWebRTCBridge {
  send: (command: NativeWebRTCCommand) => void;
}

interface NativeWebRTCCallViewProps {
  callId: string;
  callType: "AUDIO" | "VIDEO";
  videoFit: "contain" | "cover";
  showPreview: boolean;
  showChrome: boolean;
  topInset?: number;
  isMinimized?: boolean;
  onRegisterBridge: (bridge: NativeWebRTCBridge | null) => void;
  onOffer: (offer: RTCSessionDescriptionInit) => void;
  onAnswer: (answer: RTCSessionDescriptionInit) => void;
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onStateChange: (state: NativeWebRTCStateUpdate) => void;
  onBackgroundTap: () => void;
}

function buildWebRTCHtml(
  callType: "AUDIO" | "VIDEO",
  iceServers: RTCIceServer[],
): string {
  const configJson = JSON.stringify({
    callType,
    iceServers,
  }).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #060407;
    touch-action: manipulation;
  }
  #stage {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    background: #060407;
  }
  #remoteVideo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: transparent;
    display: none;
  }
  #localWrap {
    position: absolute;
    right: 16px;
    top: 84px;
    width: 112px;
    height: 148px;
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid rgba(255,255,255,0.18);
    background: #120b10;
    box-shadow: 0 12px 32px rgba(0,0,0,0.65);
    z-index: 10;
    display: none;
  }
  #localVideo {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform: scaleX(-1);
  }
</style>
</head>
<body>
  <div id="stage">
    <video id="remoteVideo" autoplay playsinline></video>
    <audio id="remoteAudio" autoplay playsinline style="display:none"></audio>
    <div id="localWrap">
      <video id="localVideo" autoplay playsinline muted></video>
    </div>
  </div>
<script>
(function() {
  var CONFIG = ${configJson};
  var isVideoCall = CONFIG.callType === "VIDEO";

  var stage = document.getElementById("stage");
  var remoteVideo = document.getElementById("remoteVideo");
  var remoteAudio = document.getElementById("remoteAudio");
  var localWrap = document.getElementById("localWrap");
  var localVideo = document.getElementById("localVideo");

  var peer = null;
  var localStream = null;
  var remoteStream = null;
  var pendingCandidates = [];
  var isMicEnabled = true;
  var isCameraEnabled = isVideoCall;
  var cameraFacingMode = "user";
  var switchingCamera = false;
  var showPreview = true;
  var isMinimized = false;
  var preferredFit = "contain";
  var closed = false;

  function post(payload) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function hasLiveRemoteVideo() {
    if (!isVideoCall || !remoteStream) return false;
    var tracks = remoteStream.getVideoTracks ? remoteStream.getVideoTracks() : [];
    for (var i = 0; i < tracks.length; i++) {
      if (tracks[i].readyState === "live" && tracks[i].enabled && !tracks[i].muted) {
        return true;
      }
    }
    return false;
  }

  function syncMediaElements() {
    var remoteVidLive = hasLiveRemoteVideo();
    remoteVideo.style.display = remoteVidLive ? "block" : "none";

    if (remoteStream) {
      if (remoteVidLive) {
        if (remoteVideo.srcObject !== remoteStream) {
          remoteVideo.srcObject = remoteStream;
          remoteVideo.play().catch(function() {});
        }
        remoteAudio.srcObject = null;
      } else {
        remoteVideo.srcObject = null;
        if (remoteAudio.srcObject !== remoteStream) {
          remoteAudio.srcObject = remoteStream;
          remoteAudio.play().catch(function() {});
        }
      }
    }

    var showLocal = Boolean(localStream && isVideoCall && isCameraEnabled && showPreview && !isMinimized);
    localWrap.style.display = showLocal ? "block" : "none";
    remoteVideo.style.objectFit = isMinimized ? "cover" : preferredFit;
    localVideo.style.transform = cameraFacingMode === "user" ? "scaleX(-1)" : "none";
    if (localStream && localVideo.srcObject !== localStream) {
      localVideo.srcObject = localStream;
      localVideo.play().catch(function() {});
    }

    post({
      type: "state",
      connectionState: peer ? peer.connectionState : "new",
      iceConnectionState: peer ? peer.iceConnectionState : "new",
      isMicEnabled: isMicEnabled,
      isCameraEnabled: isCameraEnabled,
      cameraFacingMode: cameraFacingMode,
      hasRemoteVideo: remoteVidLive,
      hasRemoteStream: Boolean(remoteStream),
    });
  }

  function formatError(err) {
    if (!err) return "Unknown media error";
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return "Microphone or camera permission was denied.";
    }
    if (err.name === "NotFoundError") {
      return "No microphone or camera device was found.";
    }
    return err.message || String(err);
  }

  async function ensureLocalStream() {
    if (localStream) return localStream;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera/microphone access is unavailable in WebView.");
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideoCall ? { facingMode: "user" } : false,
      });
    } catch (err) {
      if (isVideoCall) {
        // Fallback to audio-only if camera fails on a device
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        isCameraEnabled = false;
      } else {
        throw err;
      }
    }

    isMicEnabled = localStream.getAudioTracks().some(function(t) { return t.enabled; });
    isCameraEnabled = isVideoCall && localStream.getVideoTracks().some(function(t) { return t.enabled; });
    syncMediaElements();
    return localStream;
  }

  function ensurePeer() {
    if (peer && peer.signalingState !== "closed") return peer;
    peer = new RTCPeerConnection({ iceServers: CONFIG.iceServers });

    peer.onicecandidate = function(event) {
      if (event.candidate) {
        post({ type: "ice-candidate", candidate: event.candidate.toJSON() });
      }
    };

    peer.ontrack = function(event) {
      if (event.streams && event.streams[0]) {
        remoteStream = event.streams[0];
      } else if (event.track) {
        if (!remoteStream) remoteStream = new MediaStream();
        var exists = remoteStream.getTracks().some(function(t) { return t.id === event.track.id; });
        if (!exists) remoteStream.addTrack(event.track);
      }

      if (event.track) {
        event.track.onmute = syncMediaElements;
        event.track.onunmute = syncMediaElements;
        event.track.onended = syncMediaElements;
      }
      syncMediaElements();
    };

    peer.onconnectionstatechange = function() {
      var err = peer.connectionState === "failed"
        ? "Connection failed. Please check your network."
        : undefined;
      post({
        type: "state",
        connectionState: peer.connectionState,
        iceConnectionState: peer.iceConnectionState,
        mediaError: err,
      });
    };

    peer.oniceconnectionstatechange = function() {
      post({
        type: "state",
        connectionState: peer.connectionState,
        iceConnectionState: peer.iceConnectionState,
      });
    };

    return peer;
  }

  async function addLocalTracks(pc) {
    var stream = await ensureLocalStream();
    if (pc.signalingState === "closed") return;
    var existing = pc.getSenders().map(function(s) { return s.track; });
    stream.getTracks().forEach(function(track) {
      if (existing.indexOf(track) === -1) {
        pc.addTrack(track, stream);
      }
    });
  }

  async function flushCandidates() {
    if (!peer || peer.signalingState === "closed" || !peer.remoteDescription) return;
    while (pendingCandidates.length > 0) {
      var cand = pendingCandidates.shift();
      if (!cand) continue;
      try {
        await peer.addIceCandidate(new RTCIceCandidate(cand));
      } catch (e) {}
    }
  }

  function cleanup() {
    closed = true;
    if (peer) {
      try { peer.close(); } catch (e) {}
      peer = null;
    }
    if (localStream) {
      localStream.getTracks().forEach(function(t) { try { t.stop(); } catch (e) {} });
      localStream = null;
    }
    remoteStream = null;
    pendingCandidates = [];
    remoteVideo.srcObject = null;
    remoteAudio.srcObject = null;
    localVideo.srcObject = null;
  }

  window.__otCallCmd = async function(cmd) {
    if (!cmd || closed) return;
    try {
      if (cmd.type === "create-offer") {
        var pc = ensurePeer();
        if (pc.signalingState !== "stable" || pc.localDescription) return;
        await addLocalTracks(pc);
        if (closed || pc.signalingState !== "stable") return;
        var offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        post({ type: "offer", offer: { type: offer.type, sdp: offer.sdp } });
        return;
      }

      if (cmd.type === "handle-offer" && cmd.offer) {
        var pc2 = ensurePeer();
        if (pc2.signalingState !== "stable") return;
        await addLocalTracks(pc2);
        if (closed || pc2.signalingState === "closed") return;
        await pc2.setRemoteDescription(new RTCSessionDescription(cmd.offer));
        await flushCandidates();
        if (closed || pc2.signalingState !== "have-remote-offer") return;
        var answer = await pc2.createAnswer();
        await pc2.setLocalDescription(answer);
        post({ type: "answer", answer: { type: answer.type, sdp: answer.sdp } });
        return;
      }

      if (cmd.type === "handle-answer" && cmd.answer) {
        if (!peer || peer.signalingState !== "have-local-offer") return;
        await peer.setRemoteDescription(new RTCSessionDescription(cmd.answer));
        await flushCandidates();
        return;
      }

      if (cmd.type === "ice-candidate" && cmd.candidate) {
        if (!peer || !peer.remoteDescription) {
          pendingCandidates.push(cmd.candidate);
          return;
        }
        if (peer.signalingState === "closed") return;
        await peer.addIceCandidate(new RTCIceCandidate(cmd.candidate));
        return;
      }

      if (cmd.type === "toggle-mic") {
        if (!localStream) return;
        var audioTracks = localStream.getAudioTracks();
        if (!audioTracks.length) return;
        isMicEnabled = !audioTracks[0].enabled;
        audioTracks.forEach(function(t) { t.enabled = isMicEnabled; });
        syncMediaElements();
        return;
      }

      if (cmd.type === "toggle-camera") {
        if (!localStream) return;
        var videoTracks = localStream.getVideoTracks();
        if (!videoTracks.length) return;
        isCameraEnabled = !videoTracks[0].enabled;
        videoTracks.forEach(function(t) { t.enabled = isCameraEnabled; });
        syncMediaElements();
        return;
      }

      if (cmd.type === "switch-camera") {
        if (!isVideoCall || !localStream || switchingCamera) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

        switchingCamera = true;
        var prevFacing = cameraFacingMode;
        var nextFacing = prevFacing === "user" ? "environment" : "user";
        var oldVideoTracks = localStream.getVideoTracks();
        var oldTrack = oldVideoTracks[0] || null;
        var wasEnabled = oldTrack ? oldTrack.enabled : isCameraEnabled;
        var oldDeviceId = oldTrack && oldTrack.getSettings ? oldTrack.getSettings().deviceId : null;
        var videoSender = null;
        if (peer && peer.signalingState !== "closed") {
          var senders = peer.getSenders();
          for (var si = 0; si < senders.length; si++) {
            if (senders[si].track === oldTrack || (senders[si].track && senders[si].track.kind === "video")) {
              videoSender = senders[si];
              break;
            }
          }
        }

        try {
          post({ type: "state", mediaError: null });
          oldVideoTracks.forEach(function(t) {
            try { t.stop(); } catch (e) {}
            try { localStream.removeTrack(t); } catch (e) {}
          });

          var nextStream = null;
          var switched = false;

          try {
            nextStream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: { facingMode: { exact: nextFacing } },
            });
            switched = true;
          } catch (e1) {
            try {
              if (navigator.mediaDevices.enumerateDevices) {
                var allDevices = await navigator.mediaDevices.enumerateDevices();
                var cams = allDevices.filter(function(d) { return d.kind === "videoinput"; });
                if (cams.length > 1) {
                  var picked = null;
                  for (var ci = 0; ci < cams.length; ci++) {
                    var label = (cams[ci].label || "").toLowerCase();
                    if (nextFacing === "environment" && (label.indexOf("back") !== -1 || label.indexOf("rear") !== -1 || label.indexOf("environment") !== -1)) {
                      picked = cams[ci];
                      break;
                    }
                    if (nextFacing === "user" && (label.indexOf("front") !== -1 || label.indexOf("user") !== -1)) {
                      picked = cams[ci];
                      break;
                    }
                  }
                  if (!picked) {
                    var curIdx = -1;
                    for (var cj = 0; cj < cams.length; cj++) {
                      if (cams[cj].deviceId && cams[cj].deviceId === oldDeviceId) {
                        curIdx = cj;
                        break;
                      }
                    }
                    picked = cams[(curIdx + 1) % cams.length];
                  }
                  if (picked && picked.deviceId) {
                    nextStream = await navigator.mediaDevices.getUserMedia({
                      audio: false,
                      video: { deviceId: { exact: picked.deviceId } },
                    });
                    switched = true;
                  }
                }
              }
            } catch (e2) {}
          }

          if (!nextStream) {
            try {
              nextStream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { facingMode: nextFacing },
              });
              switched = true;
            } catch (e3) {
              nextStream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { facingMode: prevFacing },
              });
            }
          }

          if (closed) {
            nextStream.getTracks().forEach(function(t) { try { t.stop(); } catch (e) {} });
            return;
          }

          var newVideoTrack = nextStream.getVideoTracks()[0];
          if (newVideoTrack) {
            newVideoTrack.enabled = wasEnabled;
            localStream.addTrack(newVideoTrack);

            if (videoSender && peer && peer.signalingState !== "closed") {
              await videoSender.replaceTrack(newVideoTrack);
            } else if (peer && peer.signalingState !== "closed") {
              peer.addTrack(newVideoTrack, localStream);
            }

            isCameraEnabled = newVideoTrack.enabled;
            if (switched) {
              var settings = newVideoTrack.getSettings ? newVideoTrack.getSettings() : null;
              var reported = settings ? settings.facingMode : null;
              cameraFacingMode = (reported === "user" || reported === "environment") ? reported : nextFacing;
            } else {
              post({ type: "state", mediaError: "No other camera available on this device." });
            }

            localVideo.srcObject = null;
            localVideo.srcObject = localStream;
            localVideo.play().catch(function() {});
            syncMediaElements();
          }
        } catch (switchErr) {
          post({ type: "state", mediaError: "Could not switch camera." });
        } finally {
          switchingCamera = false;
        }
        return;
      }

      if (cmd.type === "set-fit") {
        preferredFit = cmd.fit === "cover" ? "cover" : "contain";
        remoteVideo.style.objectFit = isMinimized ? "cover" : preferredFit;
        return;
      }

      if (cmd.type === "set-minimized") {
        isMinimized = Boolean(cmd.minimized);
        syncMediaElements();
        return;
      }

      if (cmd.type === "resume-media") {
        if (remoteVideo.srcObject) {
          remoteVideo.play().catch(function() {});
        }
        if (remoteAudio.srcObject) {
          remoteAudio.play().catch(function() {});
        }
        if (localVideo.srcObject) {
          localVideo.play().catch(function() {});
        }
        return;
      }

      if (cmd.type === "set-preview") {
        showPreview = Boolean(cmd.show);
        if (typeof cmd.topOffset === "number") {
          localWrap.style.top = cmd.topOffset + "px";
        }
        syncMediaElements();
        return;
      }

      if (cmd.type === "cleanup") {
        cleanup();
      }
    } catch (err) {
      post({ type: "state", mediaError: formatError(err) });
    }
  };

  stage.addEventListener("click", function(e) {
    if (e.target === stage || e.target === remoteVideo) {
      post({ type: "tap" });
    }
  });

  post({ type: "ready" });
})();
</script>
</body>
</html>`;
}

export function NativeWebRTCCallView({
  callId,
  callType,
  videoFit,
  showPreview,
  showChrome,
  topInset = 0,
  isMinimized = false,
  onRegisterBridge,
  onOffer,
  onAnswer,
  onIceCandidate,
  onStateChange,
  onBackgroundTap,
}: NativeWebRTCCallViewProps) {
  const webViewRef = useRef<WebView<object> | null>(null);
  const webViewReadyRef = useRef(false);
  const queuedCommandsRef = useRef<NativeWebRTCCommand[]>([]);
  const [permissionsReady, setPermissionsReady] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const callbacksRef = useRef({
    onRegisterBridge,
    onOffer,
    onAnswer,
    onIceCandidate,
    onStateChange,
    onBackgroundTap,
  });

  useEffect(() => {
    callbacksRef.current = {
      onRegisterBridge,
      onOffer,
      onAnswer,
      onIceCandidate,
      onStateChange,
      onBackgroundTap,
    };
  }, [
    onRegisterBridge,
    onOffer,
    onAnswer,
    onIceCandidate,
    onStateChange,
    onBackgroundTap,
  ]);

  // Request native microphone (and camera for video calls) permissions before launching WebView
  useEffect(() => {
    let cancelled = false;

    async function requestPermissions() {
      try {
        const mic = await Camera.requestMicrophonePermissionsAsync();
        if (cancelled) return;
        if (!mic.granted) {
          const msg = "Microphone permission is required for calls.";
          setPermissionError(msg);
          callbacksRef.current.onStateChange({ mediaError: msg });
          return;
        }

        if (callType === "VIDEO") {
          const cam = await Camera.requestCameraPermissionsAsync();
          if (cancelled) return;
          if (!cam.granted) {
            const msg = "Camera permission is required for video calls.";
            setPermissionError(msg);
            callbacksRef.current.onStateChange({ mediaError: msg });
            return;
          }
        }

        setPermissionsReady(true);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Could not request call permissions.";
        setPermissionError(msg);
        callbacksRef.current.onStateChange({ mediaError: msg });
      }
    }

    void requestPermissions();
    return () => {
      cancelled = true;
    };
  }, [callType]);

  const dispatchToWebView = useMemo(
    () => (cmd: NativeWebRTCCommand) => {
      if (!webViewReadyRef.current || !webViewRef.current) {
        queuedCommandsRef.current.push(cmd);
        return;
      }

      const payloadJson = JSON.stringify(cmd).replace(/</g, "\\u003c");
      webViewRef.current.injectJavaScript(
        `window.__otCallCmd && window.__otCallCmd(${payloadJson}); true;`,
      );
    },
    [],
  );

  // Sync video fit and PiP preview visibility to WebView
  useEffect(() => {
    dispatchToWebView({ type: "set-fit", fit: videoFit });
  }, [videoFit, dispatchToWebView]);

  useEffect(() => {
    dispatchToWebView({
      type: "set-preview",
      show: showPreview,
      topOffset: topInset + (showChrome ? 80 : 16),
    });
  }, [showPreview, showChrome, topInset, dispatchToWebView]);

  useEffect(() => {
    dispatchToWebView({ type: "set-minimized", minimized: isMinimized });
  }, [isMinimized, dispatchToWebView]);

  // Keep call alive across app background/foreground transitions and resume playback on return
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        dispatchToWebView({ type: "resume-media" });
      }
    });

    return () => {
      subscription.remove();
    };
  }, [dispatchToWebView]);

  useEffect(() => {
    return () => {
      dispatchToWebView({ type: "cleanup" });
      callbacksRef.current.onRegisterBridge(null);
      webViewReadyRef.current = false;
      queuedCommandsRef.current = [];
    };
  }, [dispatchToWebView]);

  const html = useMemo(
    () => buildWebRTCHtml(callType, getDefaultIceServers()),
    [callType],
  );

  const baseUrl = useMemo(() => {
    const trimmed = API_URL.trim();
    return trimmed.startsWith("https://") ? trimmed : "https://ot-chat.local/";
  }, []);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type: string;
        offer?: RTCSessionDescriptionInit;
        answer?: RTCSessionDescriptionInit;
        candidate?: RTCIceCandidateInit;
        connectionState?: RTCPeerConnectionState;
        iceConnectionState?: RTCIceConnectionState;
        isMicEnabled?: boolean;
        isCameraEnabled?: boolean;
        cameraFacingMode?: "user" | "environment";
        hasRemoteVideo?: boolean;
        hasRemoteStream?: boolean;
        mediaError?: string | null;
      };

      if (msg.type === "ready") {
        webViewReadyRef.current = true;
        const queued = queuedCommandsRef.current.splice(0);
        for (const cmd of queued) {
          dispatchToWebView(cmd);
        }
        callbacksRef.current.onRegisterBridge({ send: dispatchToWebView });
        return;
      }

      if (msg.type === "offer" && msg.offer) {
        callbacksRef.current.onOffer(msg.offer);
        return;
      }

      if (msg.type === "answer" && msg.answer) {
        callbacksRef.current.onAnswer(msg.answer);
        return;
      }

      if (msg.type === "ice-candidate" && msg.candidate) {
        callbacksRef.current.onIceCandidate(msg.candidate);
        return;
      }

      if (msg.type === "state") {
        callbacksRef.current.onStateChange({
          connectionState: msg.connectionState,
          iceConnectionState: msg.iceConnectionState,
          isMicEnabled: msg.isMicEnabled,
          isCameraEnabled: msg.isCameraEnabled,
          cameraFacingMode: msg.cameraFacingMode,
          hasRemoteVideo: msg.hasRemoteVideo,
          hasRemoteStream: msg.hasRemoteStream,
          mediaError: msg.mediaError,
        });
        return;
      }

      if (msg.type === "tap") {
        callbacksRef.current.onBackgroundTap();
      }
    } catch {
      // Ignore non-JSON messages
    }
  };

  if (Platform.OS === "web") {
    return null;
  }

  if (permissionError) {
    return (
      <View className="flex-1 items-center justify-center bg-[#060407] px-6">
        <Text className="text-center text-sm text-[#ff8da0]">
          {permissionError}
        </Text>
      </View>
    );
  }

  if (!permissionsReady) {
    return (
      <View className="flex-1 items-center justify-center bg-[#060407]">
        <ActivityIndicator size="large" color="#E51937" />
        <Text className="mt-3 text-xs text-zinc-400">
          Requesting microphone{callType === "VIDEO" ? " & camera" : ""} access...
        </Text>
      </View>
    );
  }

  return (
    <WebView<object>
      key={callId}
      ref={webViewRef}
      source={{ html, baseUrl }}
      originWhitelist={["*"]}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      allowsPictureInPictureMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      mediaCapturePermissionGrantType="grant"
      allowsFullscreenVideo={false}
      scrollEnabled={false}
      bounces={false}
      onMessage={handleMessage}
      style={{ flex: 1, backgroundColor: "#060407" }}
    />
  );
}
