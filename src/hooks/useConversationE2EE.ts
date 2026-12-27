"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Message } from "@/hooks/useMessageSocket";
import {
  decryptMediaBytes,
  decryptMessagePayload,
  deriveConversationKey,
  encodeKeyAnnouncement,
  encryptMediaBytes,
  encryptMessagePayload,
  getOrCreateIdentityKeys,
  importPeerPublicKey,
  isE2EEKeyMessage,
  isE2EEMessage,
  isWebCryptoAvailable,
  parseEncryptedEnvelope,
  parseKeyAnnouncement,
  randomBytes,
  randomUuid,
  rotateIdentityKey,
  type E2EEConversationKey,
  type E2EEEncryptedMediaMeta,
  type E2EEKeyAnnouncement,
  type E2EEPlaintextPayload,
  type StoredIdentityKey,
} from "@/lib/e2ee";

export type E2EEStatus =
  | "initializing"
  | "unsupported"
  | "awaiting_peer"
  | "active";

export interface DecryptedChatMessage {
  raw: Message;
  isEncrypted: boolean;
  decryptedPayload?: E2EEPlaintextPayload;
  decryptionError?: string;
}

export interface E2EESelfTestResult {
  passed: boolean;
  durationMs: number;
  detail: string;
  testedAt: number;
}

interface UseConversationE2EEOptions {
  conversationId: string;
  currentUserId: string;
  messages: Message[];
  messagesLoading: boolean;
  connected: boolean;
  sendRawMessage: (content: string) => Promise<unknown>;
}

export function useConversationE2EE({
  conversationId,
  currentUserId,
  messages,
  messagesLoading,
  connected,
  sendRawMessage,
}: UseConversationE2EEOptions) {
  const [cryptoSupported] = useState<boolean>(() => isWebCryptoAvailable());
  const [identityReady, setIdentityReady] = useState(false);
  const [myCurrentKey, setMyCurrentKey] = useState<StoredIdentityKey | null>(
    null,
  );
  const myKeysByIdRef = useRef<Map<string, StoredIdentityKey>>(new Map());
  const derivedKeyCacheRef = useRef<Map<string, E2EEConversationKey>>(new Map());
  const publishedKeyIdsRef = useRef<Set<string>>(new Set());
  const decryptedIdsRef = useRef<Set<string>>(new Set());

  const [activeAesKey, setActiveAesKey] = useState<E2EEConversationKey | null>(null);
  const [e2eeError, setE2eeError] = useState<string | null>(null);
  const [publishingKey, setPublishingKey] = useState(false);

  const [decryptedById, setDecryptedById] = useState<
    Record<
      string,
      { payload?: E2EEPlaintextPayload; error?: string }
    >
  >({});

  // Reset per-conversation caches when conversationId changes
  useEffect(() => {
    derivedKeyCacheRef.current.clear();
    publishedKeyIdsRef.current.clear();
    decryptedIdsRef.current.clear();
  }, [conversationId]);

  // 1. Load or generate persistent ECDH P-256 identity keypair
  useEffect(() => {
    if (!cryptoSupported || !currentUserId) return;

    let cancelled = false;

    async function initKeys() {
      try {
        const { current, byKeyId } = await getOrCreateIdentityKeys(currentUserId);
        if (cancelled) return;
        myKeysByIdRef.current = byKeyId;
        setMyCurrentKey(current);
        setIdentityReady(true);
        setE2eeError(null);
      } catch (err) {
        if (cancelled) return;
        setE2eeError(
          err instanceof Error ? err.message : "Failed to initialize E2EE keys.",
        );
        setIdentityReady(true);
      }
    }

    void initKeys();
    return () => {
      cancelled = true;
    };
  }, [cryptoSupported, currentUserId]);

  // 2. Scan messages for E2EE key announcements
  const { myAnnouncedKeyIds, peerKeysById, latestPeerKey, rawVisibleMessages } =
    useMemo(() => {
      const myKeyIds = new Set<string>();
      const peerMap = new Map<string, E2EEKeyAnnouncement>();
      let latestPeer: E2EEKeyAnnouncement | null = null;
      const visible: Message[] = [];

      for (const msg of messages) {
        if (isE2EEKeyMessage(msg.content)) {
          const parsed = parseKeyAnnouncement(msg.content);
          if (!parsed) continue;

          if (parsed.uid === currentUserId || msg.senderId === currentUserId) {
            myKeyIds.add(parsed.kid);
          } else {
            peerMap.set(parsed.kid, parsed);
            latestPeer = parsed;
          }
        } else {
          visible.push(msg);
        }
      }

      return {
        myAnnouncedKeyIds: myKeyIds,
        peerKeysById: peerMap,
        latestPeerKey: latestPeer,
        rawVisibleMessages: visible,
      };
    }, [messages, currentUserId]);

  // 3. Publish my public key once per conversation if not yet announced
  const publishPublicKey = useCallback(
    async (key: StoredIdentityKey, force = false) => {
      const publishTag = `${conversationId}:${key.keyId}`;
      if (!force && publishedKeyIdsRef.current.has(publishTag)) {
        return;
      }

      publishedKeyIdsRef.current.add(publishTag);
      setPublishingKey(true);
      try {
        const encoded = encodeKeyAnnouncement({
          v: 1,
          uid: currentUserId,
          kid: key.keyId,
          pub: key.publicKeySpki,
        });
        await sendRawMessage(encoded);
      } catch (err) {
        publishedKeyIdsRef.current.delete(publishTag);
        console.error("[E2EE] Failed to publish public key:", err);
      } finally {
        setPublishingKey(false);
      }
    },
    [conversationId, currentUserId, sendRawMessage],
  );

  useEffect(() => {
    if (
      !cryptoSupported ||
      !identityReady ||
      !myCurrentKey ||
      !connected ||
      messagesLoading
    ) {
      return;
    }

    if (myAnnouncedKeyIds.has(myCurrentKey.keyId)) {
      publishedKeyIdsRef.current.add(`${conversationId}:${myCurrentKey.keyId}`);
      return;
    }

    void publishPublicKey(myCurrentKey);
  }, [
    cryptoSupported,
    identityReady,
    myCurrentKey,
    connected,
    messagesLoading,
    myAnnouncedKeyIds,
    conversationId,
    publishPublicKey,
  ]);

  // Helper to get or derive AES-256-GCM key for any (myKeyId, peerKeyId) pair
  const getDerivedKeyForPair = useCallback(
    async (
      myKeyId: string,
      peerKeyId: string,
    ): Promise<E2EEConversationKey | null> => {
      const cacheKey = `${conversationId}:${myKeyId}:${peerKeyId}`;
      const cached = derivedKeyCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const myKey = myKeysByIdRef.current.get(myKeyId);
      const peerKey = peerKeysById.get(peerKeyId);
      if (!myKey || !peerKey) return null;

      const importedPeer = await importPeerPublicKey(peerKey.pub);
      const derived = await deriveConversationKey(
        myKey.privateKey,
        importedPeer,
        conversationId,
      );
      derivedKeyCacheRef.current.set(cacheKey, derived);
      return derived;
    },
    [conversationId, peerKeysById],
  );

  // 4. Derive active AES-256-GCM key when peer key is present
  useEffect(() => {
    if (!cryptoSupported || !myCurrentKey || !latestPeerKey) {
      return;
    }

    let cancelled = false;

    async function deriveActive() {
      try {
        const derived = await getDerivedKeyForPair(
          myCurrentKey!.keyId,
          latestPeerKey!.kid,
        );

        if (cancelled) return;
        setActiveAesKey(derived);
        setE2eeError(null);
      } catch (err) {
        if (cancelled) return;
        console.error("[E2EE] Key derivation failed:", err);
        setE2eeError(
          err instanceof Error
            ? err.message
            : "Failed to derive conversation encryption key.",
        );
      }
    }

    void deriveActive();
    return () => {
      cancelled = true;
    };
  }, [
    cryptoSupported,
    myCurrentKey,
    latestPeerKey,
    conversationId,
    getDerivedKeyForPair,
  ]);

  // 5. Decrypt encrypted messages
  useEffect(() => {
    if (!cryptoSupported || !myCurrentKey || peerKeysById.size === 0) {
      return;
    }

    let cancelled = false;

    async function decryptPending() {
      const updates: Record<
        string,
        { payload?: E2EEPlaintextPayload; error?: string }
      > = {};

      for (const msg of rawVisibleMessages) {
        if (!isE2EEMessage(msg.content)) continue;
        if (decryptedIdsRef.current.has(msg.id)) continue;

        const envelope = parseEncryptedEnvelope(msg.content);
        if (!envelope) {
          decryptedIdsRef.current.add(msg.id);
          updates[msg.id] = { error: "Malformed encrypted message envelope." };
          continue;
        }

        const isMine = msg.senderId === currentUserId;
        const myKid = isMine ? envelope.sk : envelope.pk;
        const peerKid = isMine ? envelope.pk : envelope.sk;

        try {
          const aesKey = await getDerivedKeyForPair(myKid, peerKid);
          if (!aesKey) {
            updates[msg.id] = {
              error:
                "Encrypted with a different device key that is not stored on this device.",
            };
            continue;
          }

          const payload = await decryptMessagePayload(
            envelope,
            aesKey,
            conversationId,
          );
          decryptedIdsRef.current.add(msg.id);
          updates[msg.id] = { payload };
        } catch {
          decryptedIdsRef.current.add(msg.id);
          updates[msg.id] = {
            error: "Could not decrypt message (key mismatch or tampered data).",
          };
        }
      }

      if (!cancelled && Object.keys(updates).length > 0) {
        setDecryptedById((prev) => ({ ...prev, ...updates }));
      }
    }

    void decryptPending();
    return () => {
      cancelled = true;
    };
  }, [
    cryptoSupported,
    myCurrentKey,
    peerKeysById,
    rawVisibleMessages,
    currentUserId,
    conversationId,
    getDerivedKeyForPair,
  ]);

  // Build visible messages + real audit counts
  const { visibleMessages, audit } = useMemo(() => {
    let encryptedCount = 0;
    let unencryptedCount = 0;
    let failedCount = 0;
    const list: DecryptedChatMessage[] = [];

    for (const raw of rawVisibleMessages) {
      if (!isE2EEMessage(raw.content)) {
        unencryptedCount += 1;
        list.push({ raw, isEncrypted: false });
        continue;
      }

      encryptedCount += 1;
      const entry = decryptedById[raw.id];
      if (entry?.error) {
        failedCount += 1;
      }

      list.push({
        raw,
        isEncrypted: true,
        decryptedPayload: entry?.payload,
        decryptionError: entry?.error,
      });
    }

    return {
      visibleMessages: list,
      audit: {
        totalVisible: list.length,
        encryptedCount,
        unencryptedCount,
        failedCount,
      },
    };
  }, [rawVisibleMessages, decryptedById]);

  const isReady = Boolean(activeAesKey && myCurrentKey && latestPeerKey);

  const status: E2EEStatus = !cryptoSupported
    ? "unsupported"
    : !identityReady
      ? "initializing"
      : !isReady
        ? "awaiting_peer"
        : "active";

  const sendEncryptedText = useCallback(
    async (text: string) => {
      if (!activeAesKey || !myCurrentKey || !latestPeerKey) {
        throw new Error(
          "Waiting for peer encryption key before sending encrypted messages.",
        );
      }

      const ciphertext = await encryptMessagePayload(
        { v: 1, kind: "text", text },
        activeAesKey,
        conversationId,
        myCurrentKey.keyId,
        latestPeerKey.kid,
      );

      return sendRawMessage(ciphertext);
    },
    [activeAesKey, myCurrentKey, latestPeerKey, conversationId, sendRawMessage],
  );

  const sendEncryptedMedia = useCallback(
    async (media: E2EEEncryptedMediaMeta, caption?: string) => {
      if (!activeAesKey || !myCurrentKey || !latestPeerKey) {
        throw new Error(
          "Waiting for peer encryption key before sending encrypted media.",
        );
      }

      const trimmedCaption = caption?.trim();
      const ciphertext = await encryptMessagePayload(
        {
          v: 1,
          kind: "media",
          text: trimmedCaption || undefined,
          media,
        },
        activeAesKey,
        conversationId,
        myCurrentKey.keyId,
        latestPeerKey.kid,
      );

      return sendRawMessage(ciphertext);
    },
    [activeAesKey, myCurrentKey, latestPeerKey, conversationId, sendRawMessage],
  );

  const republishKey = useCallback(async () => {
    if (!myCurrentKey || !connected) return;
    await publishPublicKey(myCurrentKey, true);
  }, [myCurrentKey, connected, publishPublicKey]);

  const rotateKeyAndRepublish = useCallback(async () => {
    if (!cryptoSupported || !connected) return;
    const nextKey = await rotateIdentityKey(currentUserId);
    myKeysByIdRef.current.set(nextKey.keyId, nextKey);
    setMyCurrentKey(nextKey);
    await publishPublicKey(nextKey, true);
  }, [cryptoSupported, connected, currentUserId, publishPublicKey]);

  const runSelfTest = useCallback(async (): Promise<E2EESelfTestResult> => {
    const nowMs = () =>
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const start = nowMs();

    if (!cryptoSupported) {
      return {
        passed: false,
        durationMs: Math.round(nowMs() - start),
        detail: "E2EE crypto engine is unavailable on this device.",
        testedAt: Date.now(),
      };
    }

    if (!activeAesKey || !myCurrentKey || !latestPeerKey) {
      return {
        passed: false,
        durationMs: Math.round(nowMs() - start),
        detail:
          "Peer public key not yet received. Ask the other user to open this chat to complete ECDH P-256 key exchange.",
        testedAt: Date.now(),
      };
    }

    try {
      // 1. Test message AES-256-GCM + AAD round-trip with live conversation key
      const probeText = `probe-${randomUuid()}`;
      const wire = await encryptMessagePayload(
        { v: 1, kind: "text", text: probeText },
        activeAesKey,
        conversationId,
        myCurrentKey.keyId,
        latestPeerKey.kid,
      );
      const env = parseEncryptedEnvelope(wire);
      if (!env) throw new Error("Envelope parsing failed.");
      const decrypted = await decryptMessagePayload(
        env,
        activeAesKey,
        conversationId,
      );
      if (decrypted.text !== probeText) {
        throw new Error("Decrypted plaintext did not match probe.");
      }

      // 2. Test media AES-256-GCM + SHA-256 integrity round-trip
      const sampleMedia = randomBytes(2048);
      const encMedia = await encryptMediaBytes(sampleMedia);
      const decMedia = await decryptMediaBytes(
        encMedia.ciphertext,
        encMedia.fileKey,
        encMedia.iv,
        encMedia.sha256,
      );
      if (
        decMedia.byteLength !== sampleMedia.byteLength ||
        decMedia[0] !== sampleMedia[0] ||
        decMedia[decMedia.byteLength - 1] !== sampleMedia[sampleMedia.byteLength - 1]
      ) {
        throw new Error("Media decrypt round-trip mismatch.");
      }

      return {
        passed: true,
        durationMs: Math.max(1, Math.round(nowMs() - start)),
        detail:
          "Verified ECDH P-256 shared key, AES-256-GCM message cipher with conversation AAD, and SHA-256 media encryption round-trip.",
        testedAt: Date.now(),
      };
    } catch (err) {
      return {
        passed: false,
        durationMs: Math.round(nowMs() - start),
        detail:
          err instanceof Error ? err.message : "E2EE cryptographic self-test failed.",
        testedAt: Date.now(),
      };
    }
  }, [cryptoSupported, activeAesKey, myCurrentKey, latestPeerKey, conversationId]);

  return {
    cryptoSupported,
    status,
    isReady,
    publishingKey,
    e2eeError,
    myKeyId: myCurrentKey?.keyId ?? null,
    peerKeyId: latestPeerKey?.kid ?? null,
    visibleMessages,
    audit,
    sendEncryptedText,
    sendEncryptedMedia,
    republishKey,
    rotateKeyAndRepublish,
    runSelfTest,
  };
}
