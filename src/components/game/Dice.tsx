"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface DiceProps {
    index?: number;
    value: number;
    locked: boolean;
    onToggleLock?: () => void;
    disabled?: boolean;
    rolling?: boolean;
    rollKey?: number;
    size?: "sm" | "md" | "lg";
    scatterAngle?: number;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function Dice({
    index = 0,
    value,
    locked,
    onToggleLock,
    disabled,
    rolling,
    rollKey = 0,
    size = "lg",
    scatterAngle = 0,
}: DiceProps) {
    const [displayValue, setDisplayValue] = React.useState(value);
    const idSuffix = React.useId().replace(/:/g, "");

    // Durante el lanzamiento, ciclar caras brevemente para sensación táctil real
    React.useEffect(() => {
        if (!rolling || locked) {
            setDisplayValue(value);
            return;
        }
        const interval = setInterval(() => {
            setDisplayValue(Math.floor(Math.random() * 6) + 1);
        }, 65);
        return () => clearInterval(interval);
    }, [rolling, locked, value]);

    React.useEffect(() => {
        if (!rolling) setDisplayValue(value);
    }, [value, rolling]);

    const pips = PIP_POSITIONS[displayValue] ?? PIP_POSITIONS[1];
    const sizeClasses =
        size === "sm"
            ? "h-12 w-12 sm:h-14 sm:w-14"
            : size === "md"
              ? "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]"
              : "h-[4.4rem] w-[4.4rem] sm:h-[5.4rem] sm:w-[5.4rem]";

    const targetRotate = locked ? 0 : scatterAngle;

    return (
        <motion.button
            layoutId={`casino-die-${index}`}
            type="button"
            disabled={disabled}
            onClick={() => !disabled && onToggleLock?.()}
            initial={false}
            animate={
                rolling && !locked
                    ? {
                          y: [0, -34, 6, -12, 0],
                          rotate: [targetRotate, targetRotate + 195 + index * 35, targetRotate + 360],
                          scale: [1, 1.16, 0.96, 1.04, 1],
                      }
                    : {
                          y: 0,
                          rotate: targetRotate,
                          scale: 1,
                      }
            }
            transition={
                rolling && !locked
                    ? {
                          duration: 0.44,
                          delay: index * 0.03,
                          ease: [0.22, 1, 0.36, 1],
                      }
                    : {
                          layout: { type: "spring", stiffness: 420, damping: 28 },
                          rotate: { type: "spring", stiffness: 260, damping: 20 },
                          scale: { duration: 0.15 },
                      }
            }
            whileHover={!disabled ? { scale: 1.07, y: -4 } : undefined}
            whileTap={!disabled ? { scale: 0.94 } : undefined}
            aria-label={`Dado ${value}${locked ? " (guardado)" : ""}`}
            data-roll-key={rollKey}
            className={cn(
                "group relative select-none focus:outline-none",
                sizeClasses,
                disabled ? "cursor-default" : "cursor-pointer"
            )}
        >
            {/* Sombra dinámica proyectada sobre el paño */}
            <motion.div
                animate={
                    rolling && !locked
                        ? { scale: [1, 0.65, 1.08, 1], opacity: [0.55, 0.2, 0.6, 0.55], y: [4, 22, 2, 4] }
                        : { scale: 1, opacity: locked ? 0.45 : 0.6, y: 5 }
                }
                transition={{ duration: 0.44, delay: index * 0.03 }}
                className="pointer-events-none absolute inset-x-1 -bottom-1.5 h-3 rounded-full bg-black/70 blur-[6px]"
            />

            {/* Halo dorado al estar guardado */}
            {locked && (
                <div className="pointer-events-none absolute -inset-1 rounded-[1.25rem] bg-amber-400/25 blur-md" />
            )}

            {/* Dado vectorial 2.5D acabado marfil de casino */}
            <svg
                viewBox="0 0 100 100"
                className={cn(
                    "relative h-full w-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)] transition-transform",
                    disabled && !locked && "opacity-90"
                )}
            >
                <defs>
                    {/* Cuerpo marfil cálido */}
                    <linearGradient id={`body-${idSuffix}`} x1="12%" y1="8%" x2="88%" y2="95%">
                        <stop offset="0%" stopColor={locked ? "#fffbeb" : "#ffffff"} />
                        <stop offset="55%" stopColor={locked ? "#fef3c7" : "#f5efe2"} />
                        <stop offset="100%" stopColor={locked ? "#f5d08a" : "#dcd1bc"} />
                    </linearGradient>

                    {/* Base biselada inferior (efecto 2.5D) */}
                    <linearGradient id={`bevel-${idSuffix}`} x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor={locked ? "#d97706" : "#c7baa3"} />
                        <stop offset="100%" stopColor={locked ? "#92400e" : "#8c806c"} />
                    </linearGradient>

                    {/* Brillo especular superior */}
                    <linearGradient id={`gloss-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
                        <stop offset="45%" stopColor="rgba(255,255,255,0.12)" />
                        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                    </linearGradient>

                    {/* Cavidad del punto negro */}
                    <radialGradient id={`pip-dark-${idSuffix}`} cx="42%" cy="38%" r="60%">
                        <stop offset="0%" stopColor="#3f3f46" />
                        <stop offset="50%" stopColor="#18181b" />
                        <stop offset="100%" stopColor="#09090b" />
                    </radialGradient>

                    {/* Cavidad del punto rubí para el 1 (estilo casino de lujo) */}
                    <radialGradient id={`pip-red-${idSuffix}`} cx="40%" cy="35%" r="62%">
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="55%" stopColor="#b91c1c" />
                        <stop offset="100%" stopColor="#7f1d1d" />
                    </radialGradient>
                </defs>

                {/* Base 2.5D (espesor inferior) */}
                <rect
                    x="4"
                    y="9"
                    width="92"
                    height="88"
                    rx="20"
                    fill={`url(#bevel-${idSuffix})`}
                />

                {/* Cara superior principal */}
                <rect
                    x="4"
                    y="4"
                    width="92"
                    height="88"
                    rx="20"
                    fill={`url(#body-${idSuffix})`}
                    stroke={locked ? "#f59e0b" : "rgba(255,255,255,0.85)"}
                    strokeWidth={locked ? "3.2" : "1.5"}
                />

                {/* Bisel interior sutil */}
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

                {/* Reflejo especular en esquina superior izquierda */}
                <path
                    d="M 22 7 H 78 C 86 7 91 12 91 20 V 34 C 66 26 36 32 9 48 V 20 C 9 12 14 7 22 7 Z"
                    fill={`url(#gloss-${idSuffix})`}
                />

                {/* Puntos (pips) cóncavos con luz de borde inferior */}
                {pips.map(([cx, cy], idx) => {
                    const isOne = displayValue === 1;
                    const r = isOne ? 11.5 : 8.4;
                    const yAdjusted = cy - 2; // Centrado en la cara superior (y: 4..92)
                    return (
                        <g key={idx}>
                            {/* Borde iluminado inferior (da profundidad de cavidad) */}
                            <circle
                                cx={cx + 0.6}
                                cy={yAdjusted + 1.1}
                                r={r}
                                fill="rgba(255,255,255,0.85)"
                            />
                            {/* Cavidad del punto */}
                            <circle
                                cx={cx}
                                cy={yAdjusted}
                                r={r}
                                fill={isOne ? `url(#pip-red-${idSuffix})` : `url(#pip-dark-${idSuffix})`}
                            />
                            {/* Sombra interna superior del punto */}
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
        </motion.button>
    );
}
