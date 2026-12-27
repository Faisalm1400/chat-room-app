"use client";

import { useEffect } from "react";

import {
  registerCallAudioUnlock,
  startCallRingtone,
  type RingtoneMode,
} from "@/lib/call-ringtone";

export function useCallRingtone(mode: RingtoneMode | null, muted = false) {
  useEffect(() => {
    return registerCallAudioUnlock();
  }, []);

  useEffect(() => {
    if (!mode || muted) {
      return;
    }

    const stopRingtone = startCallRingtone(mode);

    return () => {
      stopRingtone();
    };
  }, [mode, muted]);
}
