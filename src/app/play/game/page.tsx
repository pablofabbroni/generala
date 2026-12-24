"use client";
import * as React from "react";
import { Button } from "@/components/ui/Button";
import { ArrowLeft, Calculator, RotateCcw, Undo2, Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useGameStore } from "@/store/gameStore";
import { ScoreTable } from "@/components/game/ScoreTable";
import { getRanking } from "@/lib/scoring";
import { DiceTray } from "@/components/game/DiceTray";
import { GameOverModal } from "@/components/game/GameOverModal";
import { Modal } from "@/components/ui/Modal";
import { ScoreModal } from "@/components/game/ScoreModal";
import { calculatePotentialScores } from "@/lib/game/scoreCalculator";
import { getCPUMove } from "@/lib/game/cpuLogic";
import { useSound } from "@/hooks/useSound";
import type { Category } from "@/types/game";
import { TableFelt } from "@/components/game/TableFelt";
import { cn } from "@/lib/utils";
import { CPUScoreNotification } from "@/components/game/CPUScoreNotification";

export default function GamePage() {
  const router = useRouter();
  const {
    phase,
    players,
    variants,
    scores,
    activePlayerId,
    dice,
    lockOrder,
    rollsLeft,
    startGame,
    rollDice,
    toggleDieLock,
    unlockAllDice,
    selectCategory,
    resetAll,
    isMuted,
    toggleMute,
    gameMode,
    openModal,
    closeModal,
    modal,
    setScore,
    clearScore,
    undoLastScore,
    scoreHistory,
  } = useGameStore();

  const { playSound } = useSound();
  const [isCPUMoving, setIsCPUMoving] = React.useState(false);
  const [isDiceRolling, setIsDiceRolling] = React.useState(false);
  const [rollRequestId, setRollRequestId] = React.useState(0);
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);
  const [autoTimerEnabled, setAutoTimerEnabled] = React.useState(true);
  const [countdown, setCountdown] = React.useState<number | null>(null);

  const [cpuNotification, setCpuNotification] = React.useState<{
    playerName: string;
    category: string;
    score: number;
    visible: boolean;
  } | null>(null);

  const gameTopRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (phase === "setup") {
      startGame();
    }
  }, [phase, startGame]);

  const activePlayer = players.find((p) => p.id === activePlayerId) || players[0];
  const isUserTurn = Boolean(activePlayer && !activePlayer.isCPU);

  React.useEffect(() => {
    if (gameMode !== "digital") return;
    if (activePlayer?.isCPU && !isCPUMoving) {
      const t = setTimeout(() => {
        gameTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 250);
      return () => clearTimeout(t);
    }
  }, [activePlayerId, gameMode, activePlayer?.isCPU, isCPUMoving]);

  // Lógica de turnos de la CPU (solo en modo digital)
  React.useEffect(() => {
    if (gameMode !== "digital" || phase !== "playing") {
      setIsCPUMoving(false);
      return;
    }

    const currentPlayer = players.find((p) => p.id === activePlayerId) || players[0];
    if (!currentPlayer?.isCPU) {
      setIsCPUMoving(false);
      return;
    }

    setCountdown(null);
    let cancelled = false;

    const runCPUMove = async () => {
      setIsCPUMoving(true);
      try {
        await new Promise((r) => setTimeout(r, rollsLeft === 3 ? 650 : 1100));
        if (cancelled) return;

        const state = useGameStore.getState();
        const cpu = state.players.find((p) => p.id === state.activePlayerId);
        if (!cpu?.isCPU || state.phase !== "playing" || state.gameMode !== "digital") return;

        const move = getCPUMove(
          state.dice,
          state.rollsLeft,
          state.scores[cpu.id] || {},
          cpu.difficulty || "medium",
          state.variants
        );

        if (move.action === "roll") {
          const desired = new Set(move.lockIndices ?? []);
          let toggled = false;
          if (state.rollsLeft < 3) {
            for (let i = 0; i < state.dice.length; i++) {
              const shouldLock = desired.has(i);
              if (state.dice[i].locked !== shouldLock) {
                state.toggleDieLock(i);
                toggled = true;
              }
            }
          }
          if (toggled) {
            playSound("diceLock");
            await new Promise((r) => setTimeout(r, 450));
          }
          if (!cancelled) {
            setRollRequestId((n) => n + 1);
          }
        } else if (move.action === "select" && move.category) {
          const potScores = calculatePotentialScores(
            state.dice,
            state.scores[cpu.id] || {},
            state.rollsLeft
          );
          const scoreValue = potScores[move.category] ?? 0;

          playSound("scoreSelect");
          state.selectCategory(move.category);

          setCpuNotification({
            playerName: cpu.name,
            category: move.category,
            score: scoreValue,
            visible: true,
          });

          setTimeout(() => {
            setCpuNotification((prev) => (prev ? { ...prev, visible: false } : null));
          }, 2400);
        }
      } finally {
        if (!cancelled) setIsCPUMoving(false);
      }
    };

    void runCPUMove();
    return () => {
      cancelled = true;
    };
  }, [gameMode, phase, activePlayerId, rollsLeft, players, playSound]);

  // Temporizador de 10s EXCLUSIVO para modo digital (NUNCA en Anotador manual)
  React.useEffect(() => {
    const shouldRunTimer =
      gameMode === "digital" &&
      autoTimerEnabled &&
      phase === "playing" &&
      isUserTurn &&
      rollsLeft > 0 &&
      !isDiceRolling &&
      !modal;

    if (!shouldRunTimer) {
      setCountdown(null);
      return;
    }

    setCountdown(10);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [gameMode, autoTimerEnabled, phase, isUserTurn, rollsLeft, activePlayerId, isDiceRolling, modal]);

  React.useEffect(() => {
    if (gameMode === "digital" && autoTimerEnabled && countdown === 0 && isUserTurn && rollsLeft > 0 && !isDiceRolling) {
      setRollRequestId((n) => n + 1);
    }
  }, [gameMode, autoTimerEnabled, countdown, isUserTurn, rollsLeft, isDiceRolling]);

  const isAnalog = gameMode === "analog";

  const activeScorecard = React.useMemo(
    () => (activePlayer ? scores[activePlayer.id] || {} : {}),
    [activePlayer, scores]
  );

  const diceValuesKey = dice.map((d) => d.value).join("-");
  const currentDiceValues = React.useMemo(
    () => (!isAnalog && isUserTurn && rollsLeft < 3 && !isDiceRolling ? dice.map((d) => d.value) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAnalog, isUserTurn, rollsLeft, isDiceRolling, diceValuesKey]
  );

  const potentialScores = React.useMemo(
    () =>
      !isAnalog && isUserTurn && rollsLeft < 3 && !isDiceRolling
        ? calculatePotentialScores(dice, activeScorecard, rollsLeft)
        : {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAnalog, isUserTurn, diceValuesKey, activeScorecard, rollsLeft, isDiceRolling]
  );

  const handleCellClick = React.useCallback(
    (pid: string, cat: Category) => {
      if (gameMode === "analog") {
        openModal(pid, cat);
        return;
      }
      const canSelect = pid === activePlayerId && isUserTurn && rollsLeft < 3 && !isDiceRolling;
      if (canSelect) {
        playSound("scoreSelect");
        selectCategory(cat);
      }
    },
    [gameMode, openModal, activePlayerId, isUserTurn, rollsLeft, isDiceRolling, playSound, selectCategory]
  );

  const ranking = React.useMemo(() => getRanking(players, scores, variants), [players, scores, variants]);
  const formattedRanking = React.useMemo(
    () =>
      ranking.map((r) => ({
        playerId: r.id,
        name: r.name,
        color: r.color,
        total: r.total,
      })),
    [ranking]
  );

  const selectedPlayer = players.find((p) => p.id === modal?.playerId) ?? null;
  const selectedCategory = (modal?.category ?? null) as Category | null;
  const currentValue =
    selectedPlayer && selectedCategory ? scores[selectedPlayer.id]?.[selectedCategory] : undefined;

  if (phase === "setup") return null;

  return (
    <TableFelt>
      {cpuNotification && !isAnalog && (
        <CPUScoreNotification
          playerName={cpuNotification.playerName}
          category={cpuNotification.category}
          score={cpuNotification.score}
          visible={cpuNotification.visible}
        />
      )}

      {/* En PC (lg+) ocupa exactamente el viewport restante sin scroll de página */}
      <div
        ref={gameTopRef}
        className={cn(
          "mx-auto max-w-[1440px] flex flex-col gap-2.5 lg:gap-3",
          !isAnalog ? "lg:h-[calc(100vh-5.75rem)]" : "max-w-2xl pb-10"
        )}
      >
        {/* Barra Superior Unificada y Compacta (Salir + Turno Activo + Controles) */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowExitConfirm(true)}
              className="h-9 px-2.5 sm:px-3 bg-zinc-900/80 hover:bg-zinc-800 border border-white/10 shrink-0"
            >
              <ArrowLeft className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Salir</span>
            </Button>

            {/* Indicador de Turno integrado en la barra para ahorrar altura en PC y móvil */}
            {activePlayer && (
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/85 px-3 py-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activePlayer.color }}
                />
                <span className="text-[10px] font-bold uppercase tracking-widest text-white/40 hidden sm:inline">
                  Turno
                </span>
                <span className="text-xs font-black text-white uppercase tracking-tight truncate max-w-[120px] sm:max-w-[180px]">
                  {activePlayer.name}
                </span>
                {activePlayer.isCPU && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-400 uppercase shrink-0">
                    CPU
                  </span>
                )}
              </div>
            )}

            {isAnalog && (
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
                <Calculator className="h-3 w-3" />
                Anotador
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAnalog && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => undoLastScore()}
                disabled={scoreHistory.length === 0}
                className="h-9 px-2.5 sm:px-3 border border-white/10 bg-zinc-900/80 hover:bg-zinc-800"
                title="Deshacer último puntaje"
              >
                <Undo2 className="h-4 w-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Deshacer</span>
              </Button>
            )}

            {!isAnalog && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => toggleMute()}
                className={cn(
                  "h-9 w-9 p-0 border border-white/10 bg-zinc-900/80 hover:bg-zinc-800",
                  isMuted ? "text-white/40" : "text-amber-400"
                )}
                title={isMuted ? "Activar sonido" : "Silenciar"}
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={() => startGame()}
              className="h-9 px-2.5 sm:px-3 border border-white/10 bg-zinc-900/80 hover:bg-zinc-800"
              title="Reiniciar partida"
            >
              <RotateCcw className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Reiniciar</span>
            </Button>
          </div>
        </div>

        {/* Layout Principal Responsive: Stack compacto en móvil, Split 100%-viewport en PC */}
        <div
          className={cn(
            "grid grid-cols-1 gap-3 lg:gap-4 flex-1 min-h-0",
            !isAnalog ? "lg:grid-cols-12" : "w-full"
          )}
        >
          {/* Zona 3D (PC: 7-8 cols alto completo | Móvil: bloque 4:3 compacto arriba) */}
          {!isAnalog && (
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0">
              <DiceTray
                dice={dice}
                lockOrder={lockOrder}
                rollsLeft={rollsLeft}
                variants={variants}
                scorecard={activeScorecard}
                rollRequestId={rollRequestId}
                onRollComplete={rollDice}
                onToggleLock={toggleDieLock}
                onUnlockAll={unlockAllDice}
                onRollingChange={setIsDiceRolling}
                disabled={!isUserTurn || isCPUMoving}
                isCPU={Boolean(activePlayer?.isCPU)}
                countdown={countdown}
                autoTimerEnabled={autoTimerEnabled}
                onToggleAutoTimer={() => setAutoTimerEnabled((v) => !v)}
              />
            </div>
          )}

          {/* Planilla con Totales integrados */}
          <div className={cn("flex flex-col min-h-0", !isAnalog ? "lg:col-span-5 xl:col-span-4" : "w-full")}>
            <ScoreTable
              players={players}
              scores={scores}
              variants={variants}
              activePlayerId={activePlayerId}
              editable={isAnalog}
              potentialScores={potentialScores}
              onCellClick={handleCellClick}
              currentDiceValues={currentDiceValues}
            />
          </div>
        </div>

        {/* Modal de carga/edición para Anotador */}
        <ScoreModal
          open={!!modal}
          onOpenChange={(v) => {
            if (!v) closeModal();
          }}
          player={selectedPlayer}
          category={selectedCategory}
          variants={variants}
          currentValue={currentValue}
          onSave={(value) => {
            if (!selectedPlayer || !selectedCategory) return;
            setScore(selectedPlayer.id, selectedCategory, value);
          }}
          onClear={() => {
            if (!selectedPlayer || !selectedCategory) return;
            clearScore(selectedPlayer.id, selectedCategory);
          }}
        />

        {/* Modal de Fin de Partida */}
        <GameOverModal
          open={phase === "gameOver"}
          onOpenChange={(open) => {
            if (!open) startGame();
          }}
          ranking={formattedRanking}
          onNewGame={() => {
            startGame();
          }}
          onGoHome={() => {
            resetAll();
            router.push("/");
          }}
        />

        {/* Confirmación de salida */}
        <Modal
          open={showExitConfirm}
          onOpenChange={setShowExitConfirm}
          title="¿Salir de la partida?"
        >
          <div className="space-y-4">
            <p className="text-sm text-white/60">
              Si salís ahora perderás el progreso de la partida actual. ¿Estás seguro?
            </p>
            <div className="flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setShowExitConfirm(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                className="flex-1 bg-red-500 hover:bg-red-600 border-red-500/50"
                onClick={() => {
                  resetAll();
                  router.push(isAnalog ? "/login" : "/dashboard");
                }}
              >
                Salir
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </TableFelt>
  );
}
