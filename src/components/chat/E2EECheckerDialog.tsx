import { useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react-native";

import type {
  E2EESelfTestResult,
  E2EEStatus,
} from "@/hooks/useConversationE2EE";
import { isInspectGuardEnabled } from "@/components/security/SecurityGuard";
import { API_URL } from "@/lib/api";
import { getE2EEEngineInfo } from "@/lib/e2ee";

interface E2EECheckerDialogProps {
  open: boolean;
  onClose: () => void;
  conversationName: string;
  cryptoSupported: boolean;
  status: E2EEStatus;
  isReady: boolean;
  publishingKey: boolean;
  connected: boolean;
  e2eeError: string | null;
  myKeyId: string | null;
  peerKeyId: string | null;
  audit: {
    totalVisible: number;
    encryptedCount: number;
    unencryptedCount: number;
    failedCount: number;
  };
  onRepublishKey: () => Promise<void>;
  onRotateKey: () => Promise<void>;
  onRunSelfTest: () => Promise<E2EESelfTestResult>;
}

export function E2EECheckerDialog({
  open,
  onClose,
  conversationName,
  cryptoSupported,
  status,
  isReady,
  publishingKey,
  connected,
  e2eeError,
  myKeyId,
  peerKeyId,
  audit,
  onRepublishKey,
  onRotateKey,
  onRunSelfTest,
}: E2EECheckerDialogProps) {
  const [testing, setTesting] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [testResult, setTestResult] = useState<E2EESelfTestResult | null>(null);

  if (!open) return null;

  const handleSelfTest = async () => {
    setTesting(true);
    try {
      const result = await onRunSelfTest();
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  };

  const handleRotate = async () => {
    setRotating(true);
    try {
      await onRotateKey();
      setTestResult(null);
    } finally {
      setRotating(false);
    }
  };

  const statusMeta = {
    active: {
      title: "End-to-End Encrypted",
      subtitle:
        "ECDH P-256 key exchange is complete. Messages, photos, and videos are encrypted with AES-256-GCM.",
      badgeClass: "border-emerald-500/35 bg-emerald-500/10",
      textClass: "text-emerald-300",
      iconColor: "#6ee7b7",
      Icon: ShieldCheck,
    },
    awaiting_peer: {
      title: "Awaiting Peer Encryption Key",
      subtitle: `${conversationName} needs to open this conversation once to publish their ECDH public key.`,
      badgeClass: "border-amber-400/40 bg-amber-400/10",
      textClass: "text-amber-200",
      iconColor: "#fde68a",
      Icon: Lock,
    },
    initializing: {
      title: "Initializing Encryption...",
      subtitle: "Loading your device's ECDH P-256 identity key.",
      badgeClass: "border-white/15 bg-white/5",
      textClass: "text-zinc-300",
      iconColor: "#d4d4d8",
      Icon: Lock,
    },
    unsupported: {
      title: "Web Crypto Unavailable",
      subtitle:
        "End-to-end encryption requires Web Crypto (SubtleCrypto) support.",
      badgeClass: "border-[#E51937]/50 bg-[#E51937]/15",
      textClass: "text-[#ff8da0]",
      iconColor: "#ff8da0",
      Icon: ShieldAlert,
    },
  }[status];

  const StatusIcon = statusMeta.Icon;

  const isHttpsApi = API_URL.trim().startsWith("https://");
  const isSecureOrigin =
    Platform.OS !== "web"
      ? true
      : typeof window !== "undefined"
        ? Boolean(window.isSecureContext)
        : false;
  const inspectGuardActive = isInspectGuardEnabled();
  const engineInfo = getE2EEEngineInfo();

  const checks = [
    {
      label: "Crypto Engine (Web + Expo)",
      ok: cryptoSupported,
      value: cryptoSupported ? engineInfo.cryptoLabel : "Unavailable",
    },
    {
      label: "Secure Transport (HTTPS / WSS)",
      ok: isHttpsApi && isSecureOrigin,
      value: isHttpsApi && isSecureOrigin ? "Enforced" : "Check HTTPS",
    },
    {
      label: "ECDH P-256 Key Exchange",
      ok: isReady,
      value: isReady ? "Complete" : "Pending peer key",
    },
    {
      label: "Private Key Storage (No Backend DB)",
      ok: cryptoSupported,
      value: engineInfo.storageLabel,
    },
    {
      label: "Text Cipher",
      ok: isReady,
      value: "AES-256-GCM + HKDF-SHA256",
    },
    {
      label: "Photo Encryption (ImgBB)",
      ok: isReady,
      value: "AES-256-GCM (Lossless PNG)",
    },
    {
      label: "Video Encryption (Cloudinary)",
      ok: isReady,
      value: "AES-256-GCM (Chunked Blob)",
    },
    {
      label: "Inspect & Console Guard",
      ok: inspectGuardActive,
      value: inspectGuardActive ? "Active" : "Disabled",
    },
  ];

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/75 p-4"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="max-h-[90%] w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-[#120b10]"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between border-b border-white/10 px-5 py-4">
            <View className="flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-[#E51937]/20">
                <ShieldCheck size={20} color="#ff6b81" />
              </View>
              <View>
                <Text className="text-base font-bold text-white">
                  E2E Encryption Checker
                </Text>
                <Text className="text-xs text-zinc-400">{conversationName}</Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              accessibilityLabel="Close E2E Checker"
              className="rounded-lg p-1.5"
            >
              <X size={16} color="#a1a1aa" />
            </Pressable>
          </View>

          {/* Scrollable Content */}
          <ScrollView className="p-5" contentContainerClassName="gap-4 pb-6">
            {/* Status Banner */}
            <View
              className={`flex-row items-start gap-3 rounded-2xl border p-4 ${statusMeta.badgeClass}`}
            >
              <StatusIcon size={20} color={statusMeta.iconColor} />
              <View className="min-w-0 flex-1">
                <Text className={`text-sm font-semibold ${statusMeta.textClass}`}>
                  {statusMeta.title}
                </Text>
                <Text className={`mt-0.5 text-xs ${statusMeta.textClass}`}>
                  {statusMeta.subtitle}
                </Text>
              </View>
            </View>

            {e2eeError ? (
              <View className="rounded-xl border border-[#E51937]/40 bg-[#E51937]/10 px-3.5 py-2.5">
                <Text className="text-xs text-[#ff8da0]">{e2eeError}</Text>
              </View>
            ) : null}

            {/* Cryptographic & Network Checks */}
            <View className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <Text className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Encryption & Network Verification
              </Text>
              <View className="gap-2.5">
                {checks.map((check) => (
                  <View
                    key={check.label}
                    className="flex-row items-center justify-between gap-2"
                  >
                    <View className="flex-1 flex-row items-center gap-2">
                      <View
                        className={`h-2 w-2 rounded-full ${
                          check.ok ? "bg-emerald-400" : "bg-amber-400"
                        }`}
                      />
                      <Text className="flex-1 text-xs text-zinc-300">
                        {check.label}
                      </Text>
                    </View>
                    <Text className="text-[11px] text-zinc-400">
                      {check.value}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Conversation Message Audit */}
            <View className="flex-row gap-2.5">
              <View className="flex-1 items-center rounded-xl border border-white/10 bg-white/5 p-3">
                <Text className="text-lg font-bold text-emerald-400">
                  {audit.encryptedCount}
                </Text>
                <Text className="text-[11px] text-zinc-400">Encrypted</Text>
              </View>
              <View className="flex-1 items-center rounded-xl border border-white/10 bg-white/5 p-3">
                <Text className="text-lg font-bold text-zinc-200">
                  {audit.unencryptedCount}
                </Text>
                <Text className="text-[11px] text-zinc-400">Legacy Plain</Text>
              </View>
              <View className="flex-1 items-center rounded-xl border border-white/10 bg-white/5 p-3">
                <Text
                  className={`text-lg font-bold ${
                    audit.failedCount > 0 ? "text-[#ff6b81]" : "text-zinc-400"
                  }`}
                >
                  {audit.failedCount}
                </Text>
                <Text className="text-[11px] text-zinc-400">Failed</Text>
              </View>
            </View>

            {/* Key IDs */}
            <View className="flex-row gap-2.5">
              <View className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
                <Text className="text-[11px] text-zinc-500">Your Key ID</Text>
                <Text className="mt-0.5 text-xs text-zinc-200">
                  {myKeyId ?? "—"}
                </Text>
              </View>
              <View className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
                <Text className="text-[11px] text-zinc-500">Peer Key ID</Text>
                <Text className="mt-0.5 text-xs text-zinc-200">
                  {peerKeyId ?? "Pending"}
                </Text>
              </View>
            </View>

            {/* Live Self-Test Result */}
            {testResult && (
              <View
                className={`rounded-2xl border p-3.5 ${
                  testResult.passed
                    ? "border-emerald-500/35 bg-emerald-500/10"
                    : "border-[#E51937]/40 bg-[#E51937]/10"
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    {testResult.passed ? (
                      <CheckCircle2 size={16} color="#34d399" />
                    ) : (
                      <ShieldAlert size={16} color="#ff6b81" />
                    )}
                    <Text
                      className={`text-xs font-semibold ${
                        testResult.passed ? "text-emerald-200" : "text-[#ff8da0]"
                      }`}
                    >
                      {testResult.passed
                        ? "Cryptographic Self-Test Passed"
                        : "Self-Test Failed"}
                    </Text>
                  </View>
                  <Text className="text-[11px] text-zinc-300">
                    {testResult.durationMs}ms
                  </Text>
                </View>
                <Text
                  className={`mt-1 text-xs ${
                    testResult.passed ? "text-emerald-200" : "text-[#ff8da0]"
                  }`}
                >
                  {testResult.detail}
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Footer Actions */}
          <View className="flex-row flex-wrap items-center gap-2 border-t border-white/10 bg-black/30 px-5 py-4">
            <Pressable
              disabled={testing}
              onPress={() => void handleSelfTest()}
              className={`flex-row items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 ${
                testing ? "opacity-40" : ""
              }`}
            >
              <ShieldCheck size={14} color="#ff6b81" />
              <Text className="text-xs font-medium text-white">
                {testing ? "Testing..." : "Run Live Test"}
              </Text>
            </Pressable>

            <Pressable
              disabled={!connected || publishingKey}
              onPress={() => void onRepublishKey()}
              className={`flex-row items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 ${
                !connected || publishingKey ? "opacity-40" : ""
              }`}
            >
              <RefreshCw size={14} color="#d4d4d8" />
              <Text className="text-xs font-medium text-zinc-300">
                Sync Key
              </Text>
            </Pressable>

            <Pressable
              disabled={!connected || rotating || !cryptoSupported}
              onPress={() => void handleRotate()}
              className={`flex-row items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 ${
                !connected || rotating || !cryptoSupported ? "opacity-40" : ""
              }`}
            >
              <KeyRound size={14} color="#d4d4d8" />
              <Text className="text-xs font-medium text-zinc-300">
                {rotating ? "Rotating..." : "Rotate"}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
