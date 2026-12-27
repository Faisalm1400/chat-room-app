import { Platform, Vibration } from "react-native";

export type RingtoneMode = "incoming" | "outgoing";

type AudioContextConstructor = typeof AudioContext;

let sharedAudioContext: AudioContext | null = null;
let unlockRegistered = false;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }

  const win = window as Window & {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };

  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    return null;
  }

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new Ctor();
  }

  return sharedAudioContext;
}

export async function unlockCallAudio(): Promise<void> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Ignore autoplay errors until user interacts with the page.
    }
  }
}

export function registerCallAudioUnlock(): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.addEventListener !== "function" ||
    unlockRegistered
  ) {
    return () => {};
  }

  unlockRegistered = true;

  const handleInteraction = () => {
    void unlockCallAudio();
  };

  window.addEventListener("pointerdown", handleInteraction, { passive: true });
  window.addEventListener("keydown", handleInteraction, { passive: true });

  return () => {
    window.removeEventListener("pointerdown", handleInteraction);
    window.removeEventListener("keydown", handleInteraction);
    unlockRegistered = false;
  };
}

function scheduleTone(
  ctx: AudioContext,
  frequencies: number[],
  startTime: number,
  duration: number,
  peakGain: number,
  activeNodes: AudioNode[],
) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.03);
  gain.gain.setValueAtTime(peakGain, Math.max(startTime + 0.03, startTime + duration - 0.08));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  gain.connect(ctx.destination);
  activeNodes.push(gain);

  for (const freq of frequencies) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startTime);
    osc.connect(gain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
    activeNodes.push(osc);
  }
}

/**
 * Starts playing either the incoming melodic ringtone or outgoing ringback tone.
 * Returns a stop function that immediately silences all active oscillators.
 */
export function startCallRingtone(mode: RingtoneMode): () => void {
  if (Platform.OS !== "web") {
    if (mode === "incoming") {
      try {
        Vibration.vibrate([0, 500, 1000], true);
      } catch {
        // Ignore vibration permission errors
      }
      return () => {
        try {
          Vibration.cancel();
        } catch {
          // Ignore cancel errors
        }
      };
    }
    return () => {};
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return () => {};
  }

  let stopped = false;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let activeNodes: AudioNode[] = [];

  const cleanupNodes = () => {
    for (const node of activeNodes) {
      if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
        try {
          (node as OscillatorNode).stop();
        } catch {
          // Oscillator may have already stopped.
        }
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    }
    activeNodes = [];
  };

  const playCycle = async () => {
    if (stopped) return;

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    if (stopped || ctx.state !== "running") {
      return;
    }

    cleanupNodes();

    const now = ctx.currentTime + 0.02;

    if (mode === "incoming") {
      // Warm double-pulse melodic ringtone
      scheduleTone(ctx, [523.25, 659.25], now, 0.22, 0.07, activeNodes);
      scheduleTone(ctx, [659.25, 783.99], now + 0.24, 0.28, 0.07, activeNodes);
      scheduleTone(ctx, [523.25, 659.25], now + 0.68, 0.22, 0.07, activeNodes);
      scheduleTone(ctx, [659.25, 783.99], now + 0.92, 0.34, 0.07, activeNodes);
    } else {
      // Soft dual-tone outgoing ringback (440Hz + 480Hz)
      scheduleTone(ctx, [440, 480], now, 1.05, 0.045, activeNodes);
    }
  };

  void playCycle();

  const cycleMs = mode === "incoming" ? 2400 : 3200;
  intervalId = setInterval(() => {
    void playCycle();
  }, cycleMs);

  return () => {
    stopped = true;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    cleanupNodes();
  };
}
