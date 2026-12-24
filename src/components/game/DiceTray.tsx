"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Dice6, Lock, RotateCcw, Sparkles, Timer, TimerOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Category, DiceState, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { useSound } from "@/hooks/useSound";
import { detectBestHand } from "@/lib/game/scoreCalculator";

// Lazy-load 3D WebGL solo cuando se entra a la mesa digital (0 bytes en Anotador/Login/Dashboard)
const Dice3DTable = dynamic(
    () => import("./Dice3DTable").then((m) => m.Dice3DTable),
    {
        ssr: false,
        loading: () => (
            <div className="flex h-full w-full items-center justify-center bg-emerald-950/40">
                <div className="flex flex-col items-center gap-3 text-amber-400/60">
                    <Dice6 className="h-8 w-8 animate-spin" />
                    <span className="text-[10px] font-black uppercase tracking-[0.25em]">
                        Preparando mesa 3D...
                    </span>
                </div>
            </div>
        ),
    }
);

interface DiceTrayProps {
    dice: DiceState[];
    lockOrder: number[];
    rollsLeft: number;
    variants: Variants;
    scorecard?: Partial<Record<Category, number>>;
    rollRequestId?: number;
    onRollComplete: (resolvedValues: number[]) => void;
    onToggleLock: (index: number) => void;
    onUnlockAll: () => void;
    onRollingChange?: (rolling: boolean) => void;
    disabled?: boolean;
    isCPU?: boolean;
    countdown?: number | null;
    autoTimerEnabled?: boolean;
    onToggleAutoTimer?: () => void;
}

export function DiceTray({
    dice,
    lockOrder,
    rollsLeft,
    variants,
    scorecard,
    rollRequestId = 0,
    onRollComplete,
    onToggleLock,
    onUnlockAll,
    onRollingChange,
    disabled,
    isCPU,
    countdown,
    autoTimerEnabled,
    onToggleAutoTimer,
}: DiceTrayProps) {
    const { playSound } = useSound();
    const [isRolling, setIsRolling] = React.useState(false);
    const [localRollId, setLocalRollId] = React.useState(0);

    const effectiveRollRequestId = rollRequestId + localRollId;

    const handleRollStart = React.useCallback(() => {
        setIsRolling(true);
        onRollingChange?.(true);
    }, [onRollingChange]);

    const handleRollComplete = React.useCallback(
        (values: number[]) => {
            setIsRolling(false);
            onRollingChange?.(false);
            onRollComplete(values);
        },
        [onRollComplete, onRollingChange]
    );

    const handleRollButton = () => {
        if (disabled || rollsLeft === 0 || isCPU || isRolling || allLocked) return;
        setLocalRollId((n) => n + 1);
    };

    const canToggleLock = !disabled && rollsLeft < 3 && rollsLeft > 0 && !isCPU && !isRolling;

    const diceRef = React.useRef(dice);
    diceRef.current = dice;

    const handleToggleLock = React.useCallback(
        (index: number) => {
            if (!canToggleLock) return;
            const currentlyLocked = diceRef.current[index]?.locked;
            playSound("diceLock", { pitch: currentlyLocked ? 0.85 : 1.15 });
            onToggleLock(index);
        },
        [canToggleLock, onToggleLock, playSound]
    );

    const handleUnlockAll = () => {
        if (!canToggleLock) return;
        playSound("diceLock", { pitch: 0.78 });
        onUnlockAll();
    };

    const lockedCount = dice.filter((d) => d.locked).length;
    const allLocked = lockedCount === dice.length;

    const diceValuesKey = dice.map((d) => d.value).join("-");
    const detectedHand = React.useMemo(
        () => (isRolling ? null : detectBestHand(dice, rollsLeft, variants, scorecard)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [diceValuesKey, rollsLeft, variants, scorecard, isRolling]
    );

    const canRollNow = !disabled && rollsLeft > 0 && !isCPU && !isRolling && !allLocked;

    return (
        <div className="flex flex-col gap-4 w-full">
            {/* Barra Superior: Contador de Dados Guardados + Soltar todos + Reloj */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300/90">
                        Dados Guardados
                    </span>
                    <span className="rounded-full bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-400 tabular-nums">
                        {lockedCount}/5
                    </span>

                    {lockedCount > 0 && canToggleLock && (
                        <button
                            type="button"
                            onClick={handleUnlockAll}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/70 hover:text-amber-300 hover:border-amber-400/40 transition-colors active:scale-95"
                        >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Soltar todos
                        </button>
                    )}
                </div>

                {onToggleAutoTimer && (
                    <button
                        type="button"
                        onClick={onToggleAutoTimer}
                        title={autoTimerEnabled ? "Desactivar auto-tiro (10s)" : "Activar auto-tiro (10s)"}
                        className={cn(
                            "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-widest transition-colors",
                            autoTimerEnabled
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                                : "border-white/10 bg-black/30 text-white/45 hover:text-white/75"
                        )}
                    >
                        {autoTimerEnabled ? <Timer className="h-3 w-3" /> : <TimerOff className="h-3 w-3" />}
                        {autoTimerEnabled && countdown !== null && countdown !== undefined ? (
                            <span className={cn("tabular-nums", countdown <= 3 && "text-rose-400 animate-pulse")}>
                                {countdown}s
                            </span>
                        ) : (
                            <span>{autoTimerEnabled ? "10s" : "Sin reloj"}</span>
                        )}
                    </button>
                )}
            </div>

            {/* Mesa 3D WebGL (Three.js + cannon-es con física real y clic directo sobre los dados) */}
            <div className="relative h-[340px] sm:h-[420px] w-full rounded-[2rem] border border-amber-400/25 bg-[#042319] shadow-[inset_0_0_50px_rgba(0,0,0,0.7),0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden">
                <Dice3DTable
                    dice={dice}
                    lockOrder={lockOrder}
                    rollsLeft={rollsLeft}
                    rollRequestId={effectiveRollRequestId}
                    canInteract={canToggleLock}
                    onToggleLock={handleToggleLock}
                    onRollStart={handleRollStart}
                    onRollComplete={handleRollComplete}
                />

                {/* Banner de jugada válida detectada */}
                {detectedHand && !isCPU && (
                    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
                        <div
                            className={cn(
                                "inline-flex items-center gap-2 rounded-full px-4 py-1 text-[11px] font-black uppercase tracking-[0.15em] shadow-xl border",
                                detectedHand.tier === "epic"
                                    ? "bg-amber-500 text-black border-amber-200"
                                    : detectedHand.tier === "great"
                                      ? "bg-emerald-500 text-black border-emerald-200"
                                      : "bg-black/80 text-amber-300 border-amber-400/40"
                            )}
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{detectedHand.label}</span>
                            <span className="opacity-80">· {detectedHand.score} pts</span>
                        </div>
                    </div>
                )}

                {/* Prompt inicial antes del primer tiro */}
                {rollsLeft === 3 && !isCPU && !isRolling && (
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center">
                        <div className="rounded-full bg-black/75 backdrop-blur-md px-5 py-2 border border-amber-500/40 shadow-2xl">
                            <span className="text-[11px] font-black text-amber-400 uppercase tracking-[0.2em]">
                                Tu turno — Lanzá para empezar
                            </span>
                        </div>
                    </div>
                )}

                {/* Estado discreto al pie de la mesa 3D */}
                <div className="pointer-events-none absolute bottom-3 inset-x-0 z-20 text-center px-3">
                    {isCPU ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-black/70 border border-amber-500/35 px-4 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300 animate-pulse">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            Turno de la CPU...
                        </span>
                    ) : isRolling ? (
                        <span className="inline-block rounded-full bg-black/55 px-3.5 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                            Rodando sobre el paño...
                        </span>
                    ) : allLocked && rollsLeft > 0 ? (
                        <span className="inline-block rounded-full bg-black/55 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.15em] text-amber-300/95">
                            Todos guardados — Tocá un dado para soltarlo o anotá tu jugada
                        </span>
                    ) : canToggleLock ? (
                        <span className="inline-block rounded-full bg-black/45 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-100/75">
                            Tocá cualquier dado 3D para subirlo al riel o bajarlo al paño
                        </span>
                    ) : rollsLeft === 0 ? (
                        <span className="inline-block rounded-full bg-black/60 px-3.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                            Sin tiros restantes — Elegí dónde anotar en la planilla
                        </span>
                    ) : null}
                </div>
            </div>

            {/* Barra de Acción: Tiros + Botón Principal */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-[1.5rem] bg-black/40 border border-white/10 px-5 py-4">
                <div className="flex items-center gap-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/45">
                        Tiros
                    </span>
                    <div className="flex items-center gap-2">
                        {[1, 2, 3].map((step) => {
                            const available = step <= rollsLeft;
                            return (
                                <div
                                    key={step}
                                    className={cn(
                                        "h-2.5 w-8 rounded-full transition-colors duration-200",
                                        available
                                            ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.55)]"
                                            : "bg-white/10"
                                    )}
                                />
                            );
                        })}
                    </div>
                    <span className="text-xs font-black tabular-nums text-amber-400">
                        {rollsLeft}/3
                    </span>
                </div>

                <Button
                    size="lg"
                    variant="primary"
                    onClick={handleRollButton}
                    disabled={!canRollNow}
                    className={cn(
                        "w-full sm:w-auto min-w-[230px] rounded-2xl px-8 py-4 text-sm sm:text-base font-black uppercase italic tracking-[0.16em] transition-all active:scale-95",
                        canRollNow
                            ? "bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-zinc-950 border border-amber-200/70 shadow-[0_10px_25px_rgba(245,158,11,0.3)] hover:brightness-105"
                            : "bg-white/5 text-white/35 border border-white/10"
                    )}
                >
                    <Dice6 className={cn("mr-2.5 h-5 w-5", isRolling && "animate-spin")} />
                    {isRolling
                        ? "Rodando..."
                        : rollsLeft === 3
                          ? "Primer Tiro"
                          : rollsLeft === 0
                            ? "Elegí tu jugada"
                            : allLocked
                              ? "Todos guardados"
                              : `Lanzar (${rollsLeft})`}
                </Button>
            </div>
        </div>
    );
}
