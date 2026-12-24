"use client";

import { useCallback } from "react";
import { useGameStore } from "@/store/gameStore";

type SoundName = "diceRoll" | "diceHit" | "diceLock" | "scoreSelect" | "win" | "chipClink";

interface PlayOptions {
    pitch?: number;
    volume?: number;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
        void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
}

function playTap(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    gainPeak: number
) {
    // Golpe percusivo corto tipo marfil/madera sobre paño
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.42), startTime + duration);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq * 1.4, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
}

function playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    centerFreq: number,
    gainPeak: number
) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(2.5, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(startTime);
    src.stop(startTime + duration + 0.01);
}

function playTone(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = "sine"
) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
}

export function useSound() {
    const isMuted = useGameStore((s) => s.isMuted);

    const playSound = useCallback(
        (name: SoundName, options: PlayOptions = {}) => {
            if (isMuted) return;
            const ctx = getAudioContext();
            if (!ctx) return;

            const now = ctx.currentTime;
            const vol = options.volume ?? 1;
            const pitch = options.pitch ?? 1;

            switch (name) {
                case "diceRoll": {
                    // Secuencia orgánica extendida (~760ms): salida del cubilete, rebotes y asentamiento escalonado
                    const offsets = [0, 0.06, 0.13, 0.22, 0.33, 0.46, 0.6, 0.74];
                    offsets.forEach((offset, idx) => {
                        const decay = Math.max(0.32, 1 - idx * 0.09);
                        const jitter = 0.85 + Math.random() * 0.28;
                        playTap(ctx, now + offset, 920 * jitter * pitch, 0.036, 0.12 * decay * vol);
                        playNoiseBurst(ctx, now + offset, 0.03, 1680 * jitter, 0.065 * decay * vol);
                    });
                    break;
                }
                case "diceHit": {
                    const jitter = 0.9 + Math.random() * 0.2;
                    playTap(ctx, now, 780 * jitter * pitch, 0.03, 0.12 * vol);
                    playNoiseBurst(ctx, now, 0.022, 1450 * jitter, 0.05 * vol);
                    break;
                }
                case "diceLock": {
                    // Click táctil de madera y bronce al apoyar un dado en el riel
                    playTap(ctx, now, 1180 * pitch, 0.026, 0.12 * vol);
                    playTone(ctx, now + 0.008, 660 * pitch, 0.055, 0.05 * vol, "triangle");
                    break;
                }
                case "scoreSelect": {
                    // Acorde breve y cálido de confirmación
                    playTone(ctx, now, 523.25 * pitch, 0.14, 0.09 * vol, "triangle");
                    playTone(ctx, now + 0.055, 659.25 * pitch, 0.18, 0.09 * vol, "triangle");
                    break;
                }
                case "win": {
                    // Fanfarria casino elegante (Do-Mi-Sol-Do alto)
                    const notes = [523.25, 659.25, 783.99, 1046.5];
                    notes.forEach((freq, i) => {
                        playTone(ctx, now + i * 0.085, freq * pitch, 0.32, 0.11 * vol, "triangle");
                    });
                    break;
                }
                case "chipClink": {
                    // Clink cerámico de ficha de casino
                    playTone(ctx, now, 2280 * pitch, 0.07, 0.07 * vol, "sine");
                    playTone(ctx, now + 0.028, 3120 * pitch, 0.08, 0.05 * vol, "sine");
                    break;
                }
            }
        },
        [isMuted]
    );

    const stopSound = useCallback((_name: SoundName) => {
        // Los sonidos sintetizados son breves y se auto-detienen
    }, []);

    return { playSound, stopSound };
}
