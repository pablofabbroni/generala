"use client";

import * as React from "react";
import { Dice6, Lock, RotateCcw, Sparkles, Timer, TimerOff } from "lucide-react";
import { Dice } from "./Dice";
import { Button } from "@/components/ui/Button";
import { Category, DiceState, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { useSound } from "@/hooks/useSound";
import { detectBestHand } from "@/lib/game/scoreCalculator";

interface DiceTrayProps {
    dice: DiceState[];
    lockOrder: number[];
    rollsLeft: number;
    variants: Variants;
    scorecard?: Partial<Record<Category, number>>;
    onRoll: () => void;
    onToggleLock: (index: number) => void;
    onUnlockAll: () => void;
    onRollingChange?: (rolling: boolean) => void;
    disabled?: boolean;
    isCPU?: boolean;
    countdown?: number | null;
    autoTimerEnabled?: boolean;
    onToggleAutoTimer?: () => void;
}

function getScatterAngle(index: number, rollKey: number): number {
    const seed = ((index + 1) * 37 + (rollKey + 1) * 53) % 25;
    return seed - 12; // -12deg a +12deg
}

function getScatterY(index: number, rollKey: number): number {
    const seed = ((index + 3) * 23 + (rollKey + 1) * 19) % 20;
    return seed - 10; // -10px a +10px
}

export function DiceTray({
    dice,
    lockOrder,
    rollsLeft,
    variants,
    scorecard,
    onRoll,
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
    const [isAnimating, setIsAnimating] = React.useState(false);

    // Detectar cada lanzamiento (humano o CPU) por los rollKey
    const rollSignature = dice.map((d) => d.rollKey ?? 0).join("-");
    const prevSignatureRef = React.useRef(rollSignature);

    React.useEffect(() => {
        if (prevSignatureRef.current !== rollSignature && rollsLeft < 3) {
            prevSignatureRef.current = rollSignature;
            setIsAnimating(true);
            onRollingChange?.(true);
            playSound("diceRoll");
            // 950ms cubre la caída escalonada de los 5 dados (680ms..900ms + pequeño delay)
            const timer = setTimeout(() => {
                setIsAnimating(false);
                onRollingChange?.(false);
            }, 950);
            return () => clearTimeout(timer);
        }
        prevSignatureRef.current = rollSignature;
    }, [rollSignature, rollsLeft, playSound, onRollingChange]);

    const handleRoll = () => {
        if (disabled || rollsLeft === 0 || isCPU || isAnimating) return;
        onRoll();
    };

    const canToggleLock = !disabled && rollsLeft < 3 && rollsLeft > 0 && !isCPU && !isAnimating;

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

    // Orden real de casilleros ocupados de izquierda a derecha (0, 1, 2, ...)
    const orderedLockedIndices = React.useMemo(() => {
        const validFromOrder = (lockOrder || []).filter((i) => dice[i]?.locked);
        const missing = dice
            .map((d, i) => (d.locked && !validFromOrder.includes(i) ? i : -1))
            .filter((i) => i !== -1);
        return [...validFromOrder, ...missing];
    }, [dice, lockOrder]);

    const lockedCount = orderedLockedIndices.length;
    const allLocked = lockedCount === dice.length;

    const diceValuesKey = dice.map((d) => d.value).join("-");
    const detectedHand = React.useMemo(
        () => (isAnimating ? null : detectBestHand(dice, rollsLeft, variants, scorecard)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [diceValuesKey, rollsLeft, variants, scorecard, isAnimating]
    );

    const canRollNow = !disabled && rollsLeft > 0 && !isCPU && !isAnimating && !allLocked;

    return (
        <div className="flex flex-col gap-4 w-full">
            {/* Encabezado del Riel + Acciones Rápidas (Soltar todos + Reloj) */}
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

            {/* Mesa Unificada: Riel Superior (llenado secuencial de izq. a der.) + Paño Inferior */}
            <div className="dice-arena-vars relative h-[304px] sm:h-[348px] w-full rounded-[2rem] border border-amber-400/20 bg-emerald-950/35 shadow-[inset_0_0_60px_rgba(0,0,0,0.55)] overflow-hidden">
                {/* Banda Superior: 5 ranuras sin gap para que translateX(delta * 100%) sea 100% exacto */}
                <div className="dice-rack absolute inset-x-0 top-0 h-[94px] sm:h-[108px] px-2 sm:px-4 flex items-center">
                    <div className="grid grid-cols-5 w-full">
                        {[0, 1, 2, 3, 4].map((slotIdx) => {
                            const occupied = slotIdx < lockedCount;
                            return (
                                <div key={slotIdx} className="flex items-center justify-center px-1">
                                    <div
                                        className={cn(
                                            "h-[66px] w-[66px] sm:h-[82px] sm:w-[82px] rounded-2xl border transition-colors duration-200 flex items-center justify-center",
                                            occupied
                                                ? "border-amber-400/45 bg-amber-500/[0.08]"
                                                : "border-dashed border-white/10 bg-black/30"
                                        )}
                                    >
                                        {!occupied && <div className="h-1.5 w-1.5 rounded-full bg-white/15" />}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Filete dorado y marca de agua en la zona del paño */}
                <div className="pointer-events-none absolute inset-x-3 top-[104px] sm:top-[118px] bottom-3 rounded-[1.4rem] border border-amber-400/15" />
                <div className="pointer-events-none absolute inset-x-0 top-[94px] sm:top-[108px] bottom-0 flex flex-col items-center justify-center select-none opacity-[0.06]">
                    <span className="text-3xl sm:text-5xl font-black uppercase italic tracking-[0.25em] text-amber-200">
                        GENERALA
                    </span>
                    <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.5em] text-amber-200 mt-1">
                        CASINO CLUB
                    </span>
                </div>

                {/* Banner flotante de jugada válida detectada (espera a que terminen de rodar los dados) */}
                {detectedHand && !isCPU && (
                    <div className="pointer-events-none absolute inset-x-0 top-[106px] sm:top-[120px] z-20 flex justify-center">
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

                {/* Capa Persistente de los 5 Dados (GPU translate3d(X%, Ypx, 0) hacia el casillero secuencial exacto) */}
                <div className="pointer-events-none absolute inset-0 z-10 grid grid-cols-5 px-2 sm:px-4">
                    {dice.map((die, idx) => {
                        const isBeforeFirstRoll = rollsLeft === 3 && !isCPU && !isAnimating;
                        const slotIndex = die.locked ? orderedLockedIndices.indexOf(idx) : -1;
                        const deltaCols = die.locked && slotIndex >= 0 ? slotIndex - idx : 0;

                        return (
                            <div key={idx} className="pointer-events-none relative h-full">
                                <div
                                    style={{
                                        transform: die.locked
                                            ? `translate3d(${deltaCols * 100}%, 14px, 0)`
                                            : "translate3d(0%, var(--felt-y), 0)",
                                    }}
                                    className={cn(
                                        "pointer-events-none die-glide absolute inset-x-0 top-0 flex justify-center",
                                        isBeforeFirstRoll && "opacity-45"
                                    )}
                                >
                                    <Dice
                                        index={idx}
                                        value={die.value}
                                        locked={die.locked}
                                        rolling={isAnimating}
                                        rollKey={die.rollKey}
                                        onToggleLock={handleToggleLock}
                                        disabled={!canToggleLock}
                                        scatterAngle={isBeforeFirstRoll ? (idx - 2) * 5 : getScatterAngle(idx, die.rollKey)}
                                        scatterY={isBeforeFirstRoll ? 0 : getScatterY(idx, die.rollKey)}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Prompt inicial antes del primer tiro */}
                {rollsLeft === 3 && !isCPU && !isAnimating && (
                    <div className="pointer-events-none absolute inset-x-0 top-[110px] sm:top-[128px] z-20 flex justify-center">
                        <div className="rounded-full bg-black/70 px-5 py-1.5 border border-amber-500/35 shadow-lg">
                            <span className="text-[11px] font-black text-amber-400 uppercase tracking-[0.18em]">
                                Tu turno — Lanzá para empezar
                            </span>
                        </div>
                    </div>
                )}

                {/* Estado discreto al pie del paño */}
                <div className="pointer-events-none absolute bottom-3 inset-x-0 z-20 text-center">
                    {isCPU ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 border border-amber-500/35 px-4 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300 animate-pulse">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            Turno de la CPU...
                        </span>
                    ) : isAnimating ? (
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/85">
                            Lanzando dados...
                        </span>
                    ) : allLocked && rollsLeft > 0 ? (
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                            Todos guardados — Tocá un dado para soltarlo o anotá tu jugada
                        </span>
                    ) : canToggleLock ? (
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-100/55">
                            Tocá cualquier dado para acomodarlo en el riel o devolverlo al paño
                        </span>
                    ) : rollsLeft === 0 ? (
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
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
                    onClick={handleRoll}
                    disabled={!canRollNow}
                    className={cn(
                        "w-full sm:w-auto min-w-[230px] rounded-2xl px-8 py-4 text-sm sm:text-base font-black uppercase italic tracking-[0.16em] transition-all active:scale-95",
                        canRollNow
                            ? "bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-zinc-950 border border-amber-200/70 shadow-[0_10px_25px_rgba(245,158,11,0.3)] hover:brightness-105"
                            : "bg-white/5 text-white/35 border border-white/10"
                    )}
                >
                    <Dice6 className={cn("mr-2.5 h-5 w-5", isAnimating && "animate-spin")} />
                    {isAnimating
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
