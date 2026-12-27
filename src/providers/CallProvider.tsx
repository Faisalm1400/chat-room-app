import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { Platform } from "react-native";

import { useSocket } from "@/providers/SocketProvider";
import { useAuth } from "@/providers/AuthProvider";

import { useCallSocket } from "@/hooks/calls/useCallSocket";
import { useWebRTC } from "@/hooks/calls/useWebRTC";
import type {
    NativeWebRTCBridge,
    NativeWebRTCStateUpdate,
} from "@/components/call/NativeWebRTCCallView";

import type { Call, CallType, IncomingCallPayload } from "@/types/call.types";

interface PendingSignals {
    offer?: RTCSessionDescriptionInit;
    answer?: RTCSessionDescriptionInit;
    candidates: RTCIceCandidateInit[];
}

interface CallContextValue {
    initiateCall: (
        conversationId: string,
        targetUserId: string,
        type: CallType,
    ) => void;

    incomingCall: ReturnType<typeof useCallSocket>["incomingCall"];
    outgoingCall: ReturnType<typeof useCallSocket>["outgoingCall"];
    activeCall: ReturnType<typeof useCallSocket>["activeCall"];

    acceptCall: (callId: string) => void;
    rejectCall: (callId: string) => void;
    cancelCall: (callId: string) => void;
    endCall: (callId: string) => void;
    setActiveCall: (call: Call | null) => void;
    setIncomingCall: (incoming: IncomingCallPayload | null) => void;
    dismissIncomingCall: () => void;

    isConnecting: boolean;
    error: string | null;

    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    mediaError: string | null;
    connectionState: RTCPeerConnectionState;
    iceConnectionState: RTCIceConnectionState;

    isMicEnabled: boolean;
    isCameraEnabled: boolean;
    cameraFacingMode: "user" | "environment";
    isScreenSharing: boolean;

    toggleMicrophone: () => void;
    toggleCamera: () => void;
    switchCamera: () => void;
    toggleScreenShare: () => void;

    // Native WebView WebRTC bridge handlers (used on iOS/Android Expo Go)
    hasNativeRemoteVideo: boolean;
    hasNativeRemoteStream: boolean;
    registerNativeBridge: (bridge: NativeWebRTCBridge | null) => void;
    handleNativeOfferOut: (offer: RTCSessionDescriptionInit) => void;
    handleNativeAnswerOut: (answer: RTCSessionDescriptionInit) => void;
    handleNativeIceOut: (candidate: RTCIceCandidateInit) => void;
    handleNativeStateChange: (update: NativeWebRTCStateUpdate) => void;
}

const CallContext = createContext<CallContextValue | null>(null);

const IS_NATIVE = Platform.OS !== "web";

export function CallProvider({
    children,
}: {
    children: ReactNode;
}) {
    const { socket } = useSocket();
    const { user } = useAuth();

    // Socket call management
    const callSocket = useCallSocket(socket);

    const {
        initiateCall,
        incomingCall,
        outgoingCall,
        activeCall,
        acceptCall,
        rejectCall,
        cancelCall,
        endCall,
        setActiveCall,
        setIncomingCall,
        dismissIncomingCall,
        isConnecting,
        error,
        sendOffer,
        sendAnswer,
        sendIceCandidate,
    } = callSocket;

    const isCaller = activeCall?.callerId === user?.id;

    const targetUserId = activeCall
        ? isCaller
            ? activeCall.receiverId
            : activeCall.callerId
        : "";

    // Browser WebRTC management (used on Web)
    const webRTC = useWebRTC({
        callId: activeCall?.id ?? null,
        targetUserId,
        callType: activeCall?.type ?? "AUDIO",
        sendOffer,
        sendAnswer,
        sendIceCandidate,
    });

    const {
        localStream,
        remoteStream,
        mediaError: webMediaError,
        connectionState: webConnectionState,
        iceConnectionState: webIceConnectionState,
        createOffer,
        handleOffer,
        handleAnswer,
        handleIceCandidate,
        cleanup,
        isMicEnabled: webIsMicEnabled,
        isCameraEnabled: webIsCameraEnabled,
        cameraFacingMode: webCameraFacingMode,
        isScreenSharing: webIsScreenSharing,
        toggleMicrophone: webToggleMicrophone,
        toggleCamera: webToggleCamera,
        switchCamera: webSwitchCamera,
        toggleScreenShare: webToggleScreenShare,
    } = webRTC;

    // Native WebView WebRTC bridge state (scoped by callId to avoid resetting via effect)
    const nativeBridgeRef = useRef<NativeWebRTCBridge | null>(null);
    const [nativeState, setNativeState] = useState<{
        callId: string | null;
        connectionState: RTCPeerConnectionState;
        iceConnectionState: RTCIceConnectionState;
        isMicEnabled: boolean;
        isCameraEnabled: boolean;
        cameraFacingMode: "user" | "environment";
        mediaError: string | null;
        hasRemoteVideo: boolean;
        hasRemoteStream: boolean;
    }>({
        callId: null,
        connectionState: "new",
        iceConnectionState: "new",
        isMicEnabled: true,
        isCameraEnabled: false,
        cameraFacingMode: "user",
        mediaError: null,
        hasRemoteVideo: false,
        hasRemoteStream: false,
    });

    const activeCallId = activeCall?.id ?? null;
    const activeNativeState =
        activeCallId && nativeState.callId === activeCallId
            ? nativeState
            : null;
    const nativeConnectionState = activeNativeState?.connectionState ?? "new";
    const nativeIceState = activeNativeState?.iceConnectionState ?? "new";
    const nativeMicEnabled = activeNativeState?.isMicEnabled ?? true;
    const nativeCameraEnabled =
        activeNativeState?.isCameraEnabled ?? activeCall?.type === "VIDEO";
    const nativeCameraFacingMode =
        activeNativeState?.cameraFacingMode ?? "user";
    const nativeMediaError = activeNativeState?.mediaError ?? null;
    const hasNativeRemoteVideo = activeNativeState?.hasRemoteVideo ?? false;
    const hasNativeRemoteStream = activeNativeState?.hasRemoteStream ?? false;

    const activeCallRef = useRef(activeCall);
    const incomingCallRef = useRef(incomingCall);
    const isCallerRef = useRef(isCaller);
    const targetUserIdRef = useRef(targetUserId);
    const initiatedOfferCallIdRef = useRef<string | null>(null);
    const pendingSignalsRef = useRef<Map<string, PendingSignals>>(new Map());

    useEffect(() => {
        activeCallRef.current = activeCall;
        incomingCallRef.current = incomingCall;
        isCallerRef.current = isCaller;
        targetUserIdRef.current = targetUserId;
    }, [activeCall, incomingCall, isCaller, targetUserId]);

    // Reset native offer-initiation guard when activeCall changes or ends
    useEffect(() => {
        if (!IS_NATIVE) return;
        initiatedOfferCallIdRef.current = null;
    }, [activeCall?.id]);

    const registerNativeBridge = useCallback(
        (bridge: NativeWebRTCBridge | null) => {
            nativeBridgeRef.current = bridge;

            if (!bridge || !IS_NATIVE) {
                return;
            }

            const currentCall = activeCallRef.current;
            if (!currentCall?.id) {
                return;
            }

            // Flush any signals that arrived while WebView was initializing
            const buffered = pendingSignalsRef.current.get(currentCall.id);
            if (buffered) {
                pendingSignalsRef.current.delete(currentCall.id);
                if (buffered.offer && !isCallerRef.current) {
                    bridge.send({ type: "handle-offer", offer: buffered.offer });
                }
                if (buffered.answer && isCallerRef.current) {
                    bridge.send({
                        type: "handle-answer",
                        answer: buffered.answer,
                    });
                }
                for (const candidate of buffered.candidates) {
                    bridge.send({ type: "ice-candidate", candidate });
                }
            }

            // If caller, kick off WebRTC offer now that WebView is ready
            if (
                isCallerRef.current &&
                initiatedOfferCallIdRef.current !== currentCall.id
            ) {
                initiatedOfferCallIdRef.current = currentCall.id;
                bridge.send({ type: "create-offer" });
            }
        },
        [],
    );

    const handleNativeOfferOut = useCallback(
        (offer: RTCSessionDescriptionInit) => {
            const callId = activeCallRef.current?.id;
            const target = targetUserIdRef.current;
            if (!callId || !target) return;
            sendOffer({ callId, targetUserId: target, offer });
        },
        [sendOffer],
    );

    const handleNativeAnswerOut = useCallback(
        (answer: RTCSessionDescriptionInit) => {
            const callId = activeCallRef.current?.id;
            const target = targetUserIdRef.current;
            if (!callId || !target) return;
            sendAnswer({ callId, targetUserId: target, answer });
        },
        [sendAnswer],
    );

    const handleNativeIceOut = useCallback(
        (candidate: RTCIceCandidateInit) => {
            const callId = activeCallRef.current?.id;
            const target = targetUserIdRef.current;
            if (!callId || !target) return;
            sendIceCandidate({ callId, targetUserId: target, candidate });
        },
        [sendIceCandidate],
    );

    const handleNativeStateChange = useCallback(
        (update: NativeWebRTCStateUpdate) => {
            const currentCall = activeCallRef.current;
            const currentCallId = currentCall?.id ?? null;
            if (!currentCallId) return;

            setNativeState((prev) => {
                const base =
                    prev.callId === currentCallId
                        ? prev
                        : {
                              callId: currentCallId,
                              connectionState:
                                  "new" as RTCPeerConnectionState,
                              iceConnectionState:
                                  "new" as RTCIceConnectionState,
                              isMicEnabled: true,
                              isCameraEnabled: currentCall?.type === "VIDEO",
                              cameraFacingMode: "user" as
                                  | "user"
                                  | "environment",
                              mediaError: null,
                              hasRemoteVideo: false,
                              hasRemoteStream: false,
                          };

                return {
                    ...base,
                    connectionState:
                        update.connectionState !== undefined
                            ? update.connectionState
                            : base.connectionState,
                    iceConnectionState:
                        update.iceConnectionState !== undefined
                            ? update.iceConnectionState
                            : base.iceConnectionState,
                    isMicEnabled:
                        update.isMicEnabled !== undefined
                            ? update.isMicEnabled
                            : base.isMicEnabled,
                    isCameraEnabled:
                        update.isCameraEnabled !== undefined
                            ? update.isCameraEnabled
                            : base.isCameraEnabled,
                    cameraFacingMode:
                        update.cameraFacingMode !== undefined
                            ? update.cameraFacingMode
                            : base.cameraFacingMode,
                    hasRemoteVideo:
                        update.hasRemoteVideo !== undefined
                            ? update.hasRemoteVideo
                            : base.hasRemoteVideo,
                    hasRemoteStream:
                        update.hasRemoteStream !== undefined
                            ? update.hasRemoteStream
                            : base.hasRemoteStream,
                    mediaError:
                        update.mediaError !== undefined
                            ? update.mediaError
                            : base.mediaError,
                };
            });
        },
        [],
    );

    // Web caller creates the offer once after the call becomes active.
    useEffect(() => {
        if (IS_NATIVE) return;
        if (!activeCall?.id || !isCaller) return;

        if (initiatedOfferCallIdRef.current === activeCall.id) return;
        initiatedOfferCallIdRef.current = activeCall.id;

        void createOffer();
    }, [activeCall?.id, isCaller, createOffer]);

    // Web receiver flushes any offer/ICE candidates that arrived before activeCall committed.
    useEffect(() => {
        if (IS_NATIVE) return;

        const callId = activeCall?.id;

        if (!callId) {
            initiatedOfferCallIdRef.current = null;
            return;
        }

        const buffered = pendingSignalsRef.current.get(callId);
        if (!buffered) return;

        pendingSignalsRef.current.delete(callId);

        const flushBuffered = async () => {
            if (buffered.offer && !isCaller) {
                await handleOffer(buffered.offer);
            }

            for (const candidate of buffered.candidates) {
                await handleIceCandidate(candidate);
            }
        };

        void flushBuffered();
    }, [activeCall?.id, isCaller, handleOffer, handleIceCandidate]);

    // Discard buffered signals when no active or incoming call exists.
    useEffect(() => {
        if (!activeCall?.id && !incomingCall?.callId) {
            pendingSignalsRef.current.clear();
        }
    }, [activeCall?.id, incomingCall?.callId]);

    // Global WebRTC signaling listeners (both Web & Native).
    useEffect(() => {
        if (!socket) return;

        const getOrCreateBuffer = (callId: string): PendingSignals => {
            let entry = pendingSignalsRef.current.get(callId);
            if (!entry) {
                entry = { candidates: [] };
                pendingSignalsRef.current.set(callId, entry);
            }
            return entry;
        };

        const handleOfferReceived = (payload: {
            callId: string;
            callerId: string;
            offer: RTCSessionDescriptionInit;
        }) => {
            if (IS_NATIVE) {
                if (
                    activeCallRef.current?.id === payload.callId &&
                    !isCallerRef.current &&
                    nativeBridgeRef.current
                ) {
                    nativeBridgeRef.current.send({
                        type: "handle-offer",
                        offer: payload.offer,
                    });
                    return;
                }

                if (
                    activeCallRef.current?.id === payload.callId ||
                    incomingCallRef.current?.callId === payload.callId
                ) {
                    getOrCreateBuffer(payload.callId).offer = payload.offer;
                }
                return;
            }

            if (activeCallRef.current?.id === payload.callId) {
                if (!isCallerRef.current) {
                    void handleOffer(payload.offer);
                }
                return;
            }

            if (incomingCallRef.current?.callId === payload.callId) {
                getOrCreateBuffer(payload.callId).offer = payload.offer;
            }
        };

        const handleAnswerReceived = (payload: {
            callId: string;
            userId: string;
            answer: RTCSessionDescriptionInit;
        }) => {
            if (
                activeCallRef.current?.id !== payload.callId ||
                !isCallerRef.current
            ) {
                return;
            }

            if (IS_NATIVE) {
                if (nativeBridgeRef.current) {
                    nativeBridgeRef.current.send({
                        type: "handle-answer",
                        answer: payload.answer,
                    });
                } else {
                    getOrCreateBuffer(payload.callId).answer = payload.answer;
                }
                return;
            }

            void handleAnswer(payload.answer);
        };

        const handleIceCandidateReceived = (payload: {
            callId: string;
            userId: string;
            candidate: RTCIceCandidateInit;
        }) => {
            if (IS_NATIVE) {
                if (
                    activeCallRef.current?.id === payload.callId &&
                    nativeBridgeRef.current
                ) {
                    nativeBridgeRef.current.send({
                        type: "ice-candidate",
                        candidate: payload.candidate,
                    });
                    return;
                }

                if (
                    activeCallRef.current?.id === payload.callId ||
                    incomingCallRef.current?.callId === payload.callId
                ) {
                    getOrCreateBuffer(payload.callId).candidates.push(
                        payload.candidate,
                    );
                }
                return;
            }

            if (activeCallRef.current?.id === payload.callId) {
                void handleIceCandidate(payload.candidate);
                return;
            }

            if (incomingCallRef.current?.callId === payload.callId) {
                getOrCreateBuffer(payload.callId).candidates.push(
                    payload.candidate,
                );
            }
        };

        socket.on("call:offer", handleOfferReceived);
        socket.on("call:answer", handleAnswerReceived);
        socket.on("call:ice-candidate", handleIceCandidateReceived);

        return () => {
            socket.off("call:offer", handleOfferReceived);
            socket.off("call:answer", handleAnswerReceived);
            socket.off("call:ice-candidate", handleIceCandidateReceived);
        };
    }, [socket, handleOffer, handleAnswer, handleIceCandidate]);

    // Clean up browser WebRTC media when a call ends or switches.
    useEffect(() => {
        if (IS_NATIVE || !activeCall?.id) {
            return;
        }

        return () => {
            cleanup();
        };
    }, [activeCall?.id, cleanup]);

    useEffect(() => {
        if (IS_NATIVE) return;
        return () => {
            cleanup();
        };
    }, [cleanup]);

    const toggleMicrophone = useCallback(() => {
        if (IS_NATIVE) {
            nativeBridgeRef.current?.send({ type: "toggle-mic" });
            return;
        }
        webToggleMicrophone();
    }, [webToggleMicrophone]);

    const toggleCamera = useCallback(() => {
        if (IS_NATIVE) {
            nativeBridgeRef.current?.send({ type: "toggle-camera" });
            return;
        }
        webToggleCamera();
    }, [webToggleCamera]);

    const switchCamera = useCallback(() => {
        if (IS_NATIVE) {
            nativeBridgeRef.current?.send({ type: "switch-camera" });
            return;
        }
        void webSwitchCamera();
    }, [webSwitchCamera]);

    const toggleScreenShare = useCallback(() => {
        if (IS_NATIVE) {
            handleNativeStateChange({
                mediaError:
                    "Screen sharing is available on the web version.",
            });
            return;
        }
        webToggleScreenShare();
    }, [handleNativeStateChange, webToggleScreenShare]);

    const mediaError = IS_NATIVE ? nativeMediaError : webMediaError;
    const connectionState = IS_NATIVE
        ? nativeConnectionState
        : webConnectionState;
    const iceConnectionState = IS_NATIVE
        ? nativeIceState
        : webIceConnectionState;
    const isMicEnabled = IS_NATIVE ? nativeMicEnabled : webIsMicEnabled;
    const isCameraEnabled = IS_NATIVE
        ? nativeCameraEnabled
        : webIsCameraEnabled;
    const cameraFacingMode = IS_NATIVE
        ? nativeCameraFacingMode
        : webCameraFacingMode;
    const isScreenSharing = IS_NATIVE ? false : webIsScreenSharing;

    const value = useMemo<CallContextValue>(
        () => ({
            initiateCall,
            incomingCall,
            outgoingCall,
            activeCall,

            acceptCall,
            rejectCall,
            cancelCall,
            endCall,
            setActiveCall,
            setIncomingCall,
            dismissIncomingCall,

            isConnecting,
            error,

            localStream,
            remoteStream,
            mediaError,
            connectionState,
            iceConnectionState,

            isMicEnabled,
            isCameraEnabled,
            cameraFacingMode,
            isScreenSharing,

            toggleMicrophone,
            toggleCamera,
            switchCamera,
            toggleScreenShare,

            hasNativeRemoteVideo,
            hasNativeRemoteStream,
            registerNativeBridge,
            handleNativeOfferOut,
            handleNativeAnswerOut,
            handleNativeIceOut,
            handleNativeStateChange,
        }),
        [
            initiateCall,
            incomingCall,
            outgoingCall,
            activeCall,
            acceptCall,
            rejectCall,
            cancelCall,
            endCall,
            setActiveCall,
            setIncomingCall,
            dismissIncomingCall,
            isConnecting,
            error,
            localStream,
            remoteStream,
            mediaError,
            connectionState,
            iceConnectionState,
            isMicEnabled,
            isCameraEnabled,
            cameraFacingMode,
            isScreenSharing,
            toggleMicrophone,
            toggleCamera,
            switchCamera,
            toggleScreenShare,
            hasNativeRemoteVideo,
            hasNativeRemoteStream,
            registerNativeBridge,
            handleNativeOfferOut,
            handleNativeAnswerOut,
            handleNativeIceOut,
            handleNativeStateChange,
        ],
    );

    return (
        <CallContext.Provider value={value}>
            {children}
        </CallContext.Provider>
    );
}

export function useCall() {
    const context = useContext(CallContext);

    if (!context) {
        throw new Error(
            "useCall must be used within a CallProvider",
        );
    }

    return context;
}
