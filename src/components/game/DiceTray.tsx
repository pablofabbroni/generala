"use client";

import * as React from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Dice6, Lock, Sparkles, Timer, TimerOff } from "lucide-react";
import { Dice } from "./Dice";
import { Button } from "@/components/ui/Button";
import { Category, DiceState, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { useSound } from "@/hooks/useSound";
import { detectBestHand } from "@/lib/game/scoreCalculator";

interface DiceTrayProps {
    dice: DiceState[];
    rollsLeft: number;
    variants: Variants;
    scorecard?: Partial<Record<Category, number>>;
    onRoll: () => void;
    onToggleLock: (index: number) => void;
    disabled?: boolean;
    isCPU?: boolean;
    countdown?: number | null;
    autoTimerEnabled?: boolean;
    onToggleAutoTimer?: () => void;
}

// Ángulos de dispersión orgánicos pero deterministas por dado + rollKey
function getScatterAngle(index: number, rollKey: number): number {
    const seed = ((index + 1) * 37 + (rollKey + 1) * 53) % 29;
    return seed - 14; // -14deg a +14deg
}

function getVerticalOffset(index: number, rollKey: number): number {
    const seed = ((index + 3) * 23 + (rollKey + 1) * 19) % 24;
    return seed - 12; // -12px a +12px
}

export function DiceTray({
    dice,
    rollsLeft,
    variants,
    scorecard,
    onRoll,
    onToggleLock,
    disabled,
    isCPU,
    countdown,
    autoTimerEnabled,
    onToggleAutoTimer,
}: DiceTrayProps) {
    const { playSound } = useSound();
    const [isAnimating, setIsAnimating] = React.useState(false);

    // Disparar animación también cuando la CPU tira los dados (detectando cambio de rollKey)
    const rollSignature = dice.map((d) => d.rollKey ?? 0).join("-");
    const prevSignatureRef = React.useRef(rollSignature);

    React.useEffect(() => {
        if (prevSignatureRef.current !== rollSignature && rollsLeft < 3) {
            prevSignatureRef.current = rollSignature;
            setIsAnimating(true);
            playSound("diceRoll");
            const timer = setTimeout(() => setIsAnimating(false), 480);
            return () => clearTimeout(timer);
        }
        prevSignatureRef.current = rollSignature;
    }, [rollSignature, rollsLeft, playSound]);

    const handleRoll = () => {
        if (disabled || rollsLeft === 0 || isCPU || isAnimating) return;
        onRoll();
    };

    const canToggleLock = !disabled && rollsLeft < 3 && rollsLeft > 0 && !isCPU && !isAnimating;

    const handleToggleLock = (index: number) => {
        if (!canToggleLock) return;
        const currentlyLocked = dice[index]?.locked;
        playSound("diceLock", { pitch: currentlyLocked ? 0.85 : 1.15 });
        onToggleLock(index);
    };

    const lockedDice = dice
        .map((die, index) => ({ die, index }))
        .filter(({ die }) => die.locked);

    const activeDice = dice
        .map((die, index) => ({ die, index }))
        .filter(({ die }) => !die.locked);

    const detectedHand = React.useMemo(
        () => (isAnimating ? null : detectBestHand(dice, rollsLeft, variants, scorecard)),
        [dice, rollsLeft, variants, scorecard, isAnimating]
    );

    const canRollNow = !disabled && rollsLeft > 0 && !isCPU && !isAnimating;

    return (
        <LayoutGroup id="generala-dice-table">
            <div className="flex flex-col gap-5 w-full">
                {/* 1. Riel Superior de Madera y Bronce: Dados Guardados (Hold Rack) */}
                <div className="dice-rack rounded-[1.75rem] px-4 py-3.5 sm:px-6 sm:py-4">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <Lock className="h-3.5 w-3.5 text-amber-400" />
                            <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300/90">
                                Dados Guardados
                            </span>
                            <span className="rounded-full bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-400 tabular-nums">
                                {lockedDice.length}/5
                            </span>
                        </div>

                        {/* Indicador de Timer opcional (solo en modo digital) */}
                        {onToggleAutoTimer && (
                            <button
                                type="button"
                                onClick={onToggleAutoTimer}
                                title={autoTimerEnabled ? "Desactivar auto-tiro (10s)" : "Activar auto-tiro (10s)"}
                                className={cn(
                                    "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-widest transition-all",
                                    autoTimerEnabled
                                        ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
                                        : "border-white/10 bg-white/5 text-white/40 hover:text-white/70"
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

                    {/* 5 ranuras físicas del riel */}
                    <div className="grid grid-cols-5 gap-2 sm:gap-3 min-h-[3.75rem] sm:min-h-[4.25rem] items-center">
                        {[0, 1, 2, 3, 4].map((slotIdx) => {
                            const entry = lockedDice[slotIdx];
                            return (
                                <div
                                    key={slotIdx}
                                    className={cn(
                                        "flex h-[3.6rem] sm:h-[4.25rem] items-center justify-center rounded-2xl border transition-colors",
                                        entry
                                            ? "border-amber-500/35 bg-amber-500/[0.06]"
                                            : "border-dashed border-white/10 bg-black/30"
                                    )}
                                >
                                    {entry ? (
                                        <Dice
                                            index={entry.index}
                                            value={entry.die.value}
                                            locked={true}
                                            rollKey={entry.die.rollKey}
                                            onToggleLock={() => handleToggleLock(entry.index)}
                                            disabled={!canToggleLock}
                                            size="sm"
                                        />
                                    ) : (
                                        <div className="h-2 w-2 rounded-full bg-white/10" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* 2. Paño de Lanzamiento (Arena Central) */}
                <div className="relative min-h-[250px] sm:min-h-[300px] w-full rounded-[2rem] border border-amber-400/20 bg-emerald-950/35 shadow-[inset_0_0_60px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col items-center justify-center p-5 sm:p-8">
                    {/* Filete dorado impreso en el tapete */}
                    <div className="pointer-events-none absolute inset-3 rounded-[1.5rem] border border-amber-400/15" />

                    {/* Marca de agua central del club */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center select-none opacity-[0.06]">
                        <span className="text-3xl sm:text-5xl font-black uppercase italic tracking-[0.25em] text-amber-200">
                            GENERALA
                        </span>
                        <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.5em] text-amber-200 mt-1">
                            CASINO CLUB
                        </span>
                    </div>

                    {/* Banner de jugada detectada en vivo (Servido / Full / Póker / Generala) */}
                    <AnimatePresence>
                        {detectedHand && !isCPU && (
                            <motion.div
                                key={`${detectedHand.category}-${detectedHand.score}`}
                                initial={{ opacity: 0, y: -12, scale: 0.92 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -8, scale: 0.95 }}
                                className={cn(
                                    "absolute top-5 z-20 flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] shadow-xl border backdrop-blur-md",
                                    detectedHand.tier === "epic"
                                        ? "bg-amber-500 text-black border-amber-200 shadow-amber-500/40"
                                        : detectedHand.tier === "great"
                                          ? "bg-emerald-500/90 text-black border-emerald-200 shadow-emerald-500/30"
                                          : "bg-black/70 text-amber-300 border-amber-400/40"
                                )}
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>{detectedHand.label}</span>
                                <span className="opacity-80">· {detectedHand.score} pts</span>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Estado previo al primer tiro */}
                    {rollsLeft === 3 && !isCPU && !isAnimating ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="relative z-10 flex flex-col items-center gap-4 text-center"
                        >
                            <div className="flex items-center justify-center gap-3 opacity-45 scale-90">
                                {dice.map((die, index) => (
                                    <Dice
                                        key={index}
                                        index={index}
                                        value={die.value}
                                        locked={false}
                                        disabled
                                        size="sm"
                                        scatterAngle={(index - 2) * 5}
                                    />
                                ))}
                            </div>
                            <div className="rounded-full bg-black/50 backdrop-blur-md px-5 py-2 border border-amber-500/30 shadow-lg">
                                <span className="text-xs font-black text-amber-400 uppercase tracking-[0.2em]">
                                    Tu turno — Lanzá para empezar
                                </span>
                            </div>
                        </motion.div>
                    ) : (
                        /* Dados activos sobre el paño */
                        <div className="relative z-10 flex flex-wrap items-center justify-center gap-5 sm:gap-7 py-6">
                            {activeDice.map(({ die, index }) => (
                                <div
                                    key={index}
                                    style={{
                                        transform: `translateY(${getVerticalOffset(index, die.rollKey)}px)`,
                                    }}
                                >
                                    <Dice
                                        index={index}
                                        value={die.value}
                                        locked={false}
                                        rolling={isAnimating}
                                        rollKey={die.rollKey}
                                        onToggleLock={() => handleToggleLock(index)}
                                        disabled={!canToggleLock}
                                        size="lg"
                                        scatterAngle={getScatterAngle(index, die.rollKey)}
                                    />
                                </div>
                            ))}

                            {activeDice.length === 0 && (
                                <div className="rounded-2xl border border-amber-400/25 bg-black/40 px-5 py-3 text-xs font-bold uppercase tracking-widest text-amber-300/80">
                                    Todos los dados guardados — Elegí una casilla para anotar
                                </div>
                            )}
                        </div>
                    )}

                    {/* Ayuda contextual discreta al pie del paño */}
                    <div className="pointer-events-none absolute bottom-3.5 inset-x-0 text-center">
                        {isCPU ? (
                            <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-500/30 px-4 py-1 text-[10px] font-black uppercase tracking-[0.2em] text-amber-400 animate-pulse">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                                Turno de la CPU...
                            </span>
                        ) : canToggleLock ? (
                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-100/50">
                                Tocá un dado para guardarlo o liberarlo
                            </span>
                        ) : rollsLeft === 0 ? (
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                                Sin tiros restantes — Elegí dónde anotar en la planilla
                            </span>
                        ) : null}
                    </div>
                </div>

                {/* 3. Barra de Acción (Lanzar + Tiros restantes) */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-[1.5rem] bg-black/35 border border-white/10 px-5 py-4 backdrop-blur-md">
                    {/* Indicador visual de tiros */}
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
                                            "h-2.5 w-8 rounded-full transition-all duration-300",
                                            available
                                                ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.65)]"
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

                    {/* Botón Principal de Lanzamiento */}
                    <div className="relative w-full sm:w-auto">
                        {canRollNow && (
                            <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-amber-500/25 blur-lg" />
                        )}
                        <Button
                            size="lg"
                            variant="primary"
                            onClick={handleRoll}
                            disabled={!canRollNow || activeDice.length === 0}
                            className={cn(
                                "relative w-full sm:w-auto min-w-[230px] rounded-2xl px-8 py-4 text-sm sm:text-base font-black uppercase italic tracking-[0.16em] transition-all active:scale-95",
                                canRollNow && activeDice.length > 0
                                    ? "bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-zinc-950 border border-amber-200/70 shadow-[0_10px_25px_rgba(245,158,11,0.35)] hover:brightness-105"
                                    : "bg-white/5 text-white/35 border border-white/10"
                            )}
                        >
                            <Dice6
                                className={cn(
                                    "mr-2.5 h-5 w-5 transition-transform",
                                    isAnimating && "animate-spin"
                                )}
                            />
                            {rollsLeft === 3
                                ? "Primer Tiro"
                                : rollsLeft === 0
                                  ? "Elegí tu jugada"
                                  : activeDice.length === 0
                                    ? "Todos guardados"
                                    : `Lanzar (${rollsLeft})`}
                        </Button>
                    </div>
                </div>
            </div>
        </LayoutGroup>
    );
}
