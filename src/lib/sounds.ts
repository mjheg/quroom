"use client";

type SoundName = "lobby" | "countdown" | "thinking" | "correct" | "wrong" | "drumroll" | "victory";

const SOUND_FILES: Record<SoundName, string> = {
  lobby: "/sounds/lobby.mp3",
  countdown: "/sounds/countdown.mp3",
  thinking: "/sounds/thinking.mp3",
  correct: "/sounds/correct.mp3",
  wrong: "/sounds/wrong.mp3",
  drumroll: "/sounds/drumroll.mp3",
  victory: "/sounds/victory.mp3",
};

// Loop these sounds
const LOOPING: Set<SoundName> = new Set(["lobby", "thinking"]);

class SoundManager {
  private cache = new Map<SoundName, HTMLAudioElement>();
  private currentBgm: HTMLAudioElement | null = null;
  private _muted = false;

  get muted() { return this._muted; }

  private getAudio(name: SoundName): HTMLAudioElement {
    let audio = this.cache.get(name);
    if (!audio) {
      audio = new Audio(SOUND_FILES[name]);
      audio.preload = "auto";
      if (LOOPING.has(name)) audio.loop = true;
      this.cache.set(name, audio);
    }
    return audio;
  }

  preload() {
    for (const name of Object.keys(SOUND_FILES) as SoundName[]) {
      this.getAudio(name);
    }
  }

  play(name: SoundName, volume = 0.5) {
    if (this._muted) return;
    const audio = this.getAudio(name);
    audio.volume = volume;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }

  /** Play a BGM track — stops any previous BGM */
  playBgm(name: SoundName, volume = 0.3) {
    this.stopBgm();
    if (this._muted) return;
    const audio = this.getAudio(name);
    audio.volume = volume;
    audio.currentTime = 0;
    audio.play().catch(() => {});
    this.currentBgm = audio;
  }

  stopBgm() {
    if (this.currentBgm) {
      this.currentBgm.pause();
      this.currentBgm.currentTime = 0;
      this.currentBgm = null;
    }
  }

  stop(name: SoundName) {
    const audio = this.cache.get(name);
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
  }

  stopAll() {
    for (const audio of this.cache.values()) {
      audio.pause();
      audio.currentTime = 0;
    }
    this.currentBgm = null;
  }

  toggleMute(): boolean {
    this._muted = !this._muted;
    if (this._muted) {
      this.stopAll();
    }
    return this._muted;
  }

  setMuted(muted: boolean) {
    this._muted = muted;
    if (muted) this.stopAll();
  }
}

// Singleton
let instance: SoundManager | null = null;

export function getSoundManager(): SoundManager {
  if (!instance) {
    instance = new SoundManager();
  }
  return instance;
}
