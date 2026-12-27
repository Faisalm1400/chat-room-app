import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { ShieldAlert, X } from "lucide-react-native";

const DEVTOOLS_THRESHOLD_PX = 180;

export function isInspectGuardEnabled(): boolean {
  const flag =
    process.env.EXPO_PUBLIC_DISABLE_INSPECT_GUARD ??
    process.env.NEXT_PUBLIC_DISABLE_INSPECT_GUARD;
  return flag !== "true";
}

function isEditableElement(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return false;
  }

  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }

  return target.isContentEditable;
}

export function SecurityGuard() {
  const enabled = isInspectGuardEnabled();
  const [devtoolsOpen, setDevtoolsOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    // 1. Self-XSS warning in DevTools Console + silence noisy logs in production
    const originalLog = console.log;
    const originalDebug = console.debug;
    const originalInfo = console.info;

    if (Platform.OS === "web") {
      try {
        originalLog(
          "%cSTOP! Security Warning",
          "color:#ff3654;font-size:24px;font-weight:bold;",
        );
        originalLog(
          "%cDo not paste unknown code here. Running untrusted scripts can compromise your OT Chat session and end-to-end encrypted conversations.",
          "color:#e4e4e7;font-size:13px;",
        );
      } catch {
        // Ignore console styling errors
      }
    }

    if (process.env.NODE_ENV === "production") {
      console.log = () => {};
      console.debug = () => {};
      console.info = () => {};
    }

    if (
      Platform.OS !== "web" ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return () => {
        if (process.env.NODE_ENV === "production") {
          console.log = originalLog;
          console.debug = originalDebug;
          console.info = originalInfo;
        }
      };
    }

    // 2. Block right-click Inspect / Save outside editable inputs
    const handleContextMenu = (event: MouseEvent) => {
      if (isEditableElement(event.target)) {
        return;
      }
      event.preventDefault();
    };

    // 3. Block common Inspect / DevTools / View-Source keyboard shortcuts
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toUpperCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;

      const isF12 = key === "F12";
      const isDevToolsCombo =
        ctrlOrMeta &&
        event.shiftKey &&
        (key === "I" || key === "J" || key === "C");
      const isMacDevToolsCombo =
        event.metaKey &&
        event.altKey &&
        (key === "I" || key === "J" || key === "C");
      const isViewSourceOrSave =
        ctrlOrMeta && !event.shiftKey && (key === "U" || key === "S");

      if (
        isF12 ||
        isDevToolsCombo ||
        isMacDevToolsCombo ||
        isViewSourceOrSave
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    // 4. Prevent dragging decrypted media elements out of the viewport
    const handleDragStart = (event: DragEvent) => {
      if (
        (typeof HTMLImageElement !== "undefined" &&
          event.target instanceof HTMLImageElement) ||
        (typeof HTMLVideoElement !== "undefined" &&
          event.target instanceof HTMLVideoElement)
      ) {
        event.preventDefault();
      }
    };

    // 5. Lightweight docked DevTools resize heuristic
    const checkDevtools = () => {
      const widthDiff = Math.abs(window.outerWidth - window.innerWidth);
      const heightDiff = Math.abs(window.outerHeight - window.innerHeight);
      const suspected =
        widthDiff > DEVTOOLS_THRESHOLD_PX || heightDiff > DEVTOOLS_THRESHOLD_PX;

      setDevtoolsOpen(suspected);
      if (!suspected) {
        setDismissed(false);
      }
    };

    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("dragstart", handleDragStart);
    window.addEventListener("resize", checkDevtools);

    const timer = setInterval(checkDevtools, 2000);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("dragstart", handleDragStart);
      window.removeEventListener("resize", checkDevtools);
      clearInterval(timer);

      if (process.env.NODE_ENV === "production") {
        console.log = originalLog;
        console.debug = originalDebug;
        console.info = originalInfo;
      }
    };
  }, [enabled]);

  if (!enabled || !devtoolsOpen || dismissed) {
    return null;
  }

  return (
    <View className="absolute bottom-4 right-4 z-50 max-w-sm flex-row items-center gap-2.5 rounded-2xl border border-[#E51937]/45 bg-[#160b10] px-4 py-2.5">
      <ShieldAlert size={16} color="#E51937" />
      <Text className="flex-1 text-xs leading-snug text-[#ff9aac]">
        Inspector detected. E2EE private keys remain non-extractable and wire
        payloads stay encrypted.
      </Text>
      <Pressable
        onPress={() => setDismissed(true)}
        accessibilityLabel="Dismiss security notice"
        className="rounded-md p-1"
      >
        <X size={14} color="#a1a1aa" />
      </Pressable>
    </View>
  );
}
