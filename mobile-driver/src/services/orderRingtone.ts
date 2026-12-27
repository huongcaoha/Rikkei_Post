import { Platform, Vibration } from 'react-native';
import type { AudioPlayer } from 'expo-audio';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const RINGTONE_ASSET = require('../../assets/sounds/order_ringtone.wav');

let activePlayer: AudioPlayer | null = null;
let isRinging = false;
let webInterval: ReturnType<typeof setInterval> | null = null;

function playWebChimeBurst() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay restriction errors before user gesture on Web
  }
}

export async function startOrderRingtone(): Promise<void> {
  if (isRinging) return;
  isRinging = true;

  if (Platform.OS !== 'web') {
    try {
      Vibration.vibrate([0, 700, 450], true);
    } catch {
      // Ignore vibration permission issues
    }
  } else {
    playWebChimeBurst();
    webInterval = setInterval(() => {
      if (isRinging) {
        playWebChimeBurst();
      }
    }, 2000);
    return;
  }

  try {
    const expoAudio = await import('expo-audio');
    await expoAudio.setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
    });

    if (!isRinging) return;

    const player = expoAudio.createAudioPlayer(RINGTONE_ASSET);
    player.loop = true;
    player.volume = 1.0;
    player.play();
    activePlayer = player;
  } catch {
    // Graceful fallback: vibration pattern keeps alerting even if audio focus is unavailable
  }
}

export function stopOrderRingtone(): void {
  isRinging = false;
  if (webInterval) {
    clearInterval(webInterval);
    webInterval = null;
  }
  try {
    if (Platform.OS !== 'web') {
      Vibration.cancel();
    }
  } catch {
    // Ignore cleanup errors
  }
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {
      // Ignore player cleanup errors
    }
    activePlayer = null;
  }
}
