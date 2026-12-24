"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Dice6, Lock, RotateCcw, Sparkles, Timer, TimerOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Category, DiceState, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { useSound } from "@/hooks/useSound";
import { detectBestHand } from "@/lib/game/scoreCalculator";

const Dice3DTable = dynamic(
    () => import("./Dice3DTable").then((m) => m.Dice3DTable),
    {
        ssr: false,
        loading: () => (
            <div className="flex h-full w-full items-center justify-center bg-[#061812]">
                <div className="flex flex-col items-center gap-2.5 text-amber-400/70">
                    <Dice6 className="h-7 w-7 animate-spin" />
                    <span className="text-[10px] font-black uppercase tracking-[0.22em]">
                        Cargando mesa 3D...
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
        <div className="flex flex-col gap-2.5 lg:gap-3 w-full lg:h-full">
            {/* Barra Superior Compacta: Guardados + Soltar todos + Reloj */}
            <div className="flex items-center justify-between gap-2 px-1 shrink-0">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/90 truncate">
                        Guardados
                    </span>
                    <span className="rounded-full bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-400 tabular-nums shrink-0">
                        {lockedCount}/5
                    </span>

                    {lockedCount > 0 && canToggleLock && (
                        <button
                            type="button"
                            onClick={handleUnlockAll}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-zinc-900/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/75 hover:text-amber-300 hover:border-amber-400/40 transition-colors active:scale-95 shrink-0"
                        >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Soltar
                        </button>
                    )}
                </div>

                {onToggleAutoTimer && (
                    <button
                        type="button"
                        onClick={onToggleAutoTimer}
                        title={autoTimerEnabled ? "Desactivar auto-tiro (10s)" : "Activar auto-tiro (10s)"}
                        className={cn(
                            "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest transition-colors shrink-0",
                            autoTimerEnabled
                                ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                                : "border-white/10 bg-zinc-900/80 text-white/45 hover:text-white/75"
                        )}
                    >
                        {autoTimerEnabled ? <Timer className="h-3 w-3" /> : <TimerOff className="h-3 w-3" />}
                        {autoTimerEnabled && countdown !== null && countdown !== undefined ? (
                            <span className={cn("tabular-nums", countdown <= 3 && "text-rose-400 animate-pulse")}>
                                {countdown}s
                            </span>
                        ) : (
                            <span>{autoTimerEnabled ? "10s" : "Off"}</span>
                        )}
                    </button>
                )}
            </div>

            {/* Mesa 3D Adaptativa: proporción 4:3 en móvil (calza exacto con la mesa), flex-1 a pantalla completa en PC */}
            <div className="relative w-full aspect-[4/3] max-h-[340px] sm:max-h-[420px] lg:aspect-auto lg:max-h-none lg:flex-1 lg:min-h-[360px] rounded-2xl sm:rounded-[1.75rem] border border-amber-500/25 bg-[#0b0705] shadow-[0_14px_40px_rgba(0,0,0,0.6)] overflow-hidden">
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
                    <div className="pointer-events-none absolute inset-x-0 top-2.5 z-20 flex justify-center px-2">
                        <div
                            className={cn(
                                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.14em] shadow-xl border",
                                detectedHand.tier === "epic"
                                    ? "bg-amber-500 text-black border-amber-200"
                                    : detectedHand.tier === "great"
                                      ? "bg-emerald-500 text-black border-emerald-200"
                                      : "bg-black/85 text-amber-300 border-amber-400/40"
                            )}
                        >
                            <Sparkles className="h-3 w-3 shrink-0" />
                            <span>{detectedHand.label}</span>
                            <span className="opacity-80">· {detectedHand.score} pts</span>
                        </div>
                    </div>
                )}

                {/* Prompt inicial antes del primer tiro */}
                {rollsLeft === 3 && !isCPU && !isRolling && (
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center px-3">
                        <div className="rounded-full bg-black/75 backdrop-blur-md px-4 py-1.5 border border-amber-500/40 shadow-2xl">
                            <span className="text-[10px] sm:text-[11px] font-black text-amber-400 uppercase tracking-[0.18em]">
                                Tu turno — Lanzá para empezar
                            </span>
                        </div>
                    </div>
                )}

                {/* Estado discreto al pie de la mesa 3D */}
                <div className="pointer-events-none absolute bottom-2 inset-x-0 z-20 text-center px-2">
                    {isCPU ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-black/75 border border-amber-500/35 px-3.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300 animate-pulse">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            Turno de la CPU...
                        </span>
                    ) : isRolling ? (
                        <span className="inline-block rounded-full bg-black/65 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                            Rodando...
                        </span>
                    ) : allLocked && rollsLeft > 0 ? (
                        <span className="inline-block rounded-full bg-black/65 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-300/95">
                            Todos guardados — Tocá uno para soltar o anotá
                        </span>
                    ) : canToggleLock ? (
                        <span className="inline-block rounded-full bg-black/55 px-3 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-100/80">
                            Tocá un dado para subirlo al riel o bajarlo
                        </span>
                    ) : rollsLeft === 0 ? (
                        <span className="inline-block rounded-full bg-black/75 border border-amber-500/30 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-amber-300">
                            Elegí dónde anotar en la planilla
                        </span>
                    ) : null}
                </div>
            </div>

            {/* Barra de Acción en una sola línea (compacta para móvil y siempre visible sin scroll en PC) */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-900/80 border border-white/10 px-3.5 py-2.5 sm:px-5 sm:py-3 shrink-0">
                <div className="flex items-center gap-2 sm:gap-3">
                    <span className="hidden sm:inline text-[10px] font-black uppercase tracking-[0.2em] text-white/45">
                        Tiros
                    </span>
                    <div className="flex items-center gap-1.5">
                        {[1, 2, 3].map((step) => {
                            const available = step <= rollsLeft;
                            return (
                                <div
                                    key={step}
                                    className={cn(
                                        "h-2 w-5 sm:h-2.5 sm:w-7 rounded-full transition-colors duration-200",
                                        available
                                            ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.55)]"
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
                        "min-w-[155px] sm:min-w-[210px] rounded-xl px-5 py-2.5 sm:px-7 sm:py-3 text-xs sm:text-sm font-black uppercase italic tracking-[0.14em] transition-all active:scale-95",
                        canRollNow
                            ? "bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-zinc-950 border border-amber-200/70 shadow-[0_8px_20px_rgba(245,158,11,0.3)] hover:brightness-105"
                            : "bg-white/5 text-white/35 border border-white/10"
                    )}
                >
                    <Dice6 className={cn("mr-2 h-4 w-4 sm:h-5 sm:w-5", isRolling && "animate-spin")} />
                    {isRolling
                        ? "Rodando..."
                        : rollsLeft === 3
                          ? "Primer Tiro"
                          : rollsLeft === 0
                            ? "Anotá jugada"
                            : allLocked
                              ? "Guardados"
                              : `Lanzar (${rollsLeft})`}
                </Button>
            </div>
        </div>
    );
}
