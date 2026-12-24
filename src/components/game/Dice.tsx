"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface DiceProps {
    index?: number;
    value: number;
    locked: boolean;
    onToggleLock?: (index: number) => void;
    disabled?: boolean;
    rolling?: boolean;
    rollKey?: number;
    scatterAngle?: number;
    scatterY?: number;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

function randomOtherFace(prev: number): number {
    const next = Math.floor(Math.random() * 5) + 1;
    return next >= prev ? next + 1 : next;
}

export const Dice = React.memo(function Dice({
    index = 0,
    value,
    locked,
    onToggleLock,
    disabled,
    rolling,
    rollKey = 0,
    scatterAngle = 0,
    scatterY = 0,
}: DiceProps) {
    const [displayValue, setDisplayValue] = React.useState(value);
    const idSuffix = React.useId().replace(/:/g, "");

    // Duración escalonada por dado (680ms .. 900ms) para que caigan y se frenen de forma orgánica
    const rollDurationMs = 680 + index * 55;

    // Cadencia desacelerada de caras: gira rápido al principio y se frena hasta caer en el valor final
    React.useEffect(() => {
        if (!rolling || locked) {
            setDisplayValue(value);
            return;
        }

        let cancelled = false;
        const timers: ReturnType<typeof setTimeout>[] = [];
        // Instantes de cambio de cara con desaceleración progresiva
        const stepDelays = [0, 65, 135, 215, 310, 420, 545];
        const offset = index * 32;

        stepDelays.forEach((ms) => {
            const at = ms + offset;
            if (at < rollDurationMs - 80) {
                timers.push(
                    setTimeout(() => {
                        if (!cancelled) {
                            setDisplayValue((prev) => randomOtherFace(prev));
                        }
                    }, at)
                );
            }
        });

        // Mostrar el valor definitivo justo al asentarse este dado
        timers.push(
            setTimeout(() => {
                if (!cancelled) setDisplayValue(value);
            }, rollDurationMs - 40)
        );

        return () => {
            cancelled = true;
            timers.forEach(clearTimeout);
        };
    }, [rolling, locked, value, rollKey, index, rollDurationMs]);

    const pips = PIP_POSITIONS[displayValue] ?? PIP_POSITIONS[1];

    return (
        <button
            type="button"
            disabled={disabled}
            onClick={() => !disabled && onToggleLock?.(index)}
            aria-label={`Dado ${value}${locked ? " (guardado)" : ""}`}
            style={{
                transform: locked
                    ? "translate3d(0, 0, 0) rotate(0deg) scale(0.84)"
                    : `translate3d(0, ${scatterY}px, 0) rotate(${scatterAngle}deg) scale(1)`,
            }}
            className={cn(
                "pointer-events-auto die-glide group relative h-16 w-16 sm:h-20 sm:w-20 select-none focus:outline-none touch-manipulation",
                disabled ? "cursor-default" : "cursor-pointer active:scale-95"
            )}
        >
            {/* Contenedor de lanzamiento 3D-perspective con doble rebote (solo dados sueltos) */}
            <div
                key={rolling && !locked ? `toss-${rollKey}` : "idle"}
                style={
                    rolling && !locked
                        ? {
                              animationDuration: `${rollDurationMs}ms`,
                              animationDelay: `${index * 28}ms`,
                          }
                        : undefined
                }
                className={cn(
                    "relative h-full w-full",
                    rolling && !locked && "animate-die-toss"
                )}
            >
                {/* Sombra liviana GPU-friendly */}
                <div
                    className={cn(
                        "pointer-events-none absolute inset-x-1.5 -bottom-1.5 h-3 rounded-full bg-black/60 transition-opacity duration-200",
                        locked ? "opacity-35" : "opacity-60 group-hover:opacity-75"
                    )}
                />

                {/* Halo dorado sutil al estar guardado */}
                {locked && (
                    <div className="pointer-events-none absolute -inset-1 rounded-[1.2rem] bg-amber-400/20" />
                )}

                {/* Dado vectorial 2.5D acabado marfil de casino */}
                <svg viewBox="0 0 100 100" className="relative h-full w-full">
                    <defs>
                        <linearGradient id={`body-${idSuffix}`} x1="12%" y1="8%" x2="88%" y2="95%">
                            <stop offset="0%" stopColor={locked ? "#fffbeb" : "#ffffff"} />
                            <stop offset="55%" stopColor={locked ? "#fef3c7" : "#f5efe2"} />
                            <stop offset="100%" stopColor={locked ? "#f5d08a" : "#dcd1bc"} />
                        </linearGradient>

                        <linearGradient id={`bevel-${idSuffix}`} x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor={locked ? "#d97706" : "#c7baa3"} />
                            <stop offset="100%" stopColor={locked ? "#92400e" : "#8c806c"} />
                        </linearGradient>

                        <linearGradient id={`gloss-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
                            <stop offset="45%" stopColor="rgba(255,255,255,0.12)" />
                            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                        </linearGradient>

                        <radialGradient id={`pip-dark-${idSuffix}`} cx="42%" cy="38%" r="60%">
                            <stop offset="0%" stopColor="#3f3f46" />
                            <stop offset="50%" stopColor="#18181b" />
                            <stop offset="100%" stopColor="#09090b" />
                        </radialGradient>

                        <radialGradient id={`pip-red-${idSuffix}`} cx="40%" cy="35%" r="62%">
                            <stop offset="0%" stopColor="#ef4444" />
                            <stop offset="55%" stopColor="#b91c1c" />
                            <stop offset="100%" stopColor="#7f1d1d" />
                        </radialGradient>
                    </defs>

                    <rect x="4" y="9" width="92" height="88" rx="20" fill={`url(#bevel-${idSuffix})`} />

                    <rect
                        x="4"
                        y="4"
                        width="92"
                        height="88"
                        rx="20"
                        fill={`url(#body-${idSuffix})`}
                        stroke={locked ? "#f59e0b" : "rgba(255,255,255,0.85)"}
                        strokeWidth={locked ? "3.4" : "1.5"}
                    />

                    <rect
                        x="10"
                        y="10"
                        width="80"
                        height="76"
                        rx="14"
                        fill="none"
                        stroke={locked ? "rgba(217, 119, 6, 0.25)" : "rgba(0, 0, 0, 0.05)"}
                        strokeWidth="1.2"
                    />

                    <path
                        d="M 22 7 H 78 C 86 7 91 12 91 20 V 34 C 66 26 36 32 9 48 V 20 C 9 12 14 7 22 7 Z"
                        fill={`url(#gloss-${idSuffix})`}
                    />

                    {pips.map(([cx, cy], idx) => {
                        const isOne = displayValue === 1;
                        const r = isOne ? 11.5 : 8.4;
                        const yAdjusted = cy - 2;
                        return (
                            <g key={idx}>
                                <circle cx={cx + 0.6} cy={yAdjusted + 1.1} r={r} fill="rgba(255,255,255,0.85)" />
                                <circle
                                    cx={cx}
                                    cy={yAdjusted}
                                    r={r}
                                    fill={isOne ? `url(#pip-red-${idSuffix})` : `url(#pip-dark-${idSuffix})`}
                                />
                                <circle
                                    cx={cx}
                                    cy={yAdjusted}
                                    r={r - 0.6}
                                    fill="none"
                                    stroke="rgba(0,0,0,0.45)"
                                    strokeWidth="1.2"
                                />
                            </g>
                        );
                    })}
                </svg>
            </div>
        </button>
    );
});
