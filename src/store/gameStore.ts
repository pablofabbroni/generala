"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Category, GameState, Player, Variants, DiceState, GameMode } from "@/types/game";
import { uid } from "@/lib/utils";
import { getCategories } from "@/lib/categories";
import { calculatePotentialScores } from "@/lib/game/scoreCalculator";
import { rollDice as rollDiceLogic, createInitialDice } from "@/lib/game/diceEngine";

const defaultVariants: Variants = {
  minorStraight: false,
  doubleGenerala: false,
  upperBonus63: true,
  chance: true,
};

const defaultPlayers = (): Player[] => ([
  { id: uid("p"), name: "Jugador 1", color: "#10b981", isCPU: false },
  { id: uid("v_cpu"), name: "Jugador 2", color: "#3b82f6", isCPU: false },
]);

const initialDice = createInitialDice();

type ModalState = { playerId: string; category: Category } | null;

type ScoreHistoryEntry = {
  playerId: string;
  category: Category;
  previousValue: number | undefined;
  previousActivePlayerId: string;
};

type GameStore = GameState & {
  modal: ModalState;
  isMuted: boolean;
  scoreHistory: ScoreHistoryEntry[];
  lockOrder: number[];
  toggleMute: () => void;
  setGameMode: (mode: GameMode) => void;
  setVariants: (v: Partial<Variants>) => void;
  setPlayersCount: (n: number) => void;
  updatePlayer: (id: string, patch: Partial<Player>) => void;

  // Game Actions
  startGame: () => void;
  rollDice: (resolvedValues?: number[]) => void;
  toggleDieLock: (index: number) => void;
  unlockAllDice: () => void;
  selectCategory: (category: Category) => void;

  // Scoring Actions (manual entry support)
  setScore: (playerId: string, category: Category, value: number) => void;
  clearScore: (playerId: string, category: Category) => void;
  undoLastScore: () => void;

  openModal: (playerId: string, category: Category) => void;
  closeModal: () => void;
  resetAll: () => void;
  isFinished: () => boolean;
};

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      phase: "setup",
      variants: defaultVariants,
      players: defaultPlayers(),
      scores: {},
      activePlayerId: "",
      dice: initialDice,
      rollsLeft: 3,
      winnerId: null,
      modal: null,
      isMuted: false,
      gameMode: "digital",
      scoreHistory: [],
      lockOrder: [],

      toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),

      setGameMode: (gameMode: GameMode) => set((s) => {
        const players = gameMode === "analog"
          ? s.players.map((p) => ({ ...p, isCPU: false }))
          : s.players;
        return { gameMode, players };
      }),

      setVariants: (v: Partial<Variants>) => set((s) => ({ variants: { ...s.variants, ...v } })),

      setPlayersCount: (n: number) => set((s) => {
        const next = [...s.players];
        const clamped = Math.max(1, Math.min(4, n));
        if (next.length > clamped) next.length = clamped;
        while (next.length < clamped) {
          next.push({
            id: uid("p"),
            name: `Jugador ${next.length + 1}`,
            color: pickDefaultColor(next.length),
            isCPU: false,
          });
        }
        const nextScores = { ...s.scores };
        for (const p of next) nextScores[p.id] = nextScores[p.id] ?? {};
        const validIds = new Set(next.map((p) => p.id));
        for (const id of Object.keys(nextScores)) if (!validIds.has(id)) delete nextScores[id];
        return { players: next, scores: nextScores };
      }),

      updatePlayer: (id: string, patch: Partial<Player>) => set((s) => ({
        players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })),

      startGame: () => set((s) => ({
        phase: "playing",
        activePlayerId: s.players[0].id,
        rollsLeft: 3,
        dice: createInitialDice().map((d) => ({ ...d, locked: false })),
        scores: Object.fromEntries(s.players.map((p) => [p.id, {}])),
        winnerId: null,
        scoreHistory: [],
        lockOrder: [],
      })),

      rollDice: (resolvedValues?: number[]) => set((s) => {
        if (s.rollsLeft <= 0) return {};
        const nextDice =
          Array.isArray(resolvedValues) && resolvedValues.length === s.dice.length
            ? s.dice.map((d, idx) =>
                d.locked
                  ? d
                  : {
                      ...d,
                      value: Math.max(1, Math.min(6, Math.round(resolvedValues[idx]))),
                      rollKey: (d.rollKey ?? 0) + 1,
                    }
              )
            : rollDiceLogic(s.dice);
        return {
          dice: nextDice,
          rollsLeft: s.rollsLeft - 1,
        };
      }),

      toggleDieLock: (index: number) => set((s) => {
        if (s.rollsLeft === 3 || s.rollsLeft === 0) return {};
        const nextDice = [...s.dice];
        const nextLocked = !nextDice[index].locked;
        nextDice[index] = { ...nextDice[index], locked: nextLocked };

        const currentOrder = Array.isArray(s.lockOrder)
          ? s.lockOrder.filter((i) => nextDice[i]?.locked && i !== index)
          : [];
        const nextOrder = nextLocked ? [...currentOrder, index] : currentOrder;

        return { dice: nextDice, lockOrder: nextOrder };
      }),

      unlockAllDice: () => set((s) => {
        if (s.rollsLeft === 3 || s.rollsLeft === 0) return {};
        if (!s.dice.some((d) => d.locked)) return {};
        return {
          dice: s.dice.map((d) => ({ ...d, locked: false })),
          lockOrder: [],
        };
      }),

      selectCategory: (category: Category) => set((s) => {
        const currentScorecard = s.scores[s.activePlayerId] || {};
        const potentialScores = calculatePotentialScores(s.dice, currentScorecard, s.rollsLeft);
        const finalScore = potentialScores[category] ?? 0;

        const nextScores = {
          ...s.scores,
          [s.activePlayerId]: {
            ...currentScorecard,
            [category]: finalScore,
          },
        };

        const currentPlayerIdx = s.players.findIndex((p) => p.id === s.activePlayerId);
        const nextPlayerIdx = (currentPlayerIdx + 1) % s.players.length;
        const nextPlayerId = s.players[nextPlayerIdx].id;

        const categories = getCategories(s.variants);
        const isFinished = s.players.every((p) =>
          categories.every((cat) => nextScores[p.id]?.[cat] !== undefined)
        );

        return {
          scores: nextScores,
          activePlayerId: nextPlayerId,
          rollsLeft: 3,
          dice: createInitialDice().map((d) => ({ ...d, locked: false })),
          lockOrder: [],
          phase: isFinished ? "gameOver" : "playing",
        };
      }),

      setScore: (playerId: string, category: Category, value: number) => set((s) => {
        const prevVal = s.scores[playerId]?.[category];
        const wasEmpty = prevVal === undefined;

        const nextScores = {
          ...s.scores,
          [playerId]: { ...(s.scores[playerId] ?? {}), [category]: value },
        };

        // Solo avanzar el turno automáticamente cuando se carga una celda vacía
        let nextPlayerId = s.activePlayerId;
        if (wasEmpty) {
          const baseIdx = s.players.findIndex((p) => p.id === playerId);
          const idx = baseIdx >= 0 ? baseIdx : s.players.findIndex((p) => p.id === s.activePlayerId);
          nextPlayerId = s.players[(idx + 1) % s.players.length].id;
        }

        const categories = getCategories(s.variants);
        const isFinished = s.players.every((p) =>
          categories.every((cat) => nextScores[p.id]?.[cat] !== undefined)
        );

        const nextHistory = [
          ...s.scoreHistory.slice(-29),
          {
            playerId,
            category,
            previousValue: prevVal,
            previousActivePlayerId: s.activePlayerId,
          },
        ];

        return {
          scores: nextScores,
          activePlayerId: nextPlayerId,
          phase: isFinished ? "gameOver" : "playing",
          scoreHistory: nextHistory,
        };
      }),

      clearScore: (playerId: string, category: Category) => set((s) => {
        const prevVal = s.scores[playerId]?.[category];
        const current = { ...(s.scores[playerId] ?? {}) };
        delete current[category];

        const nextHistory =
          prevVal !== undefined
            ? [
                ...s.scoreHistory.slice(-29),
                {
                  playerId,
                  category,
                  previousValue: prevVal,
                  previousActivePlayerId: s.activePlayerId,
                },
              ]
            : s.scoreHistory;

        return {
          scores: { ...s.scores, [playerId]: current },
          phase: "playing",
          scoreHistory: nextHistory,
        };
      }),

      undoLastScore: () => set((s) => {
        if (s.scoreHistory.length === 0) return {};
        const last = s.scoreHistory[s.scoreHistory.length - 1];
        const playerScores = { ...(s.scores[last.playerId] ?? {}) };

        if (last.previousValue === undefined) {
          delete playerScores[last.category];
        } else {
          playerScores[last.category] = last.previousValue;
        }

        return {
          scores: { ...s.scores, [last.playerId]: playerScores },
          activePlayerId: last.previousActivePlayerId || s.activePlayerId,
          phase: "playing",
          scoreHistory: s.scoreHistory.slice(0, -1),
        };
      }),

      openModal: (playerId: string, category: Category) => set({ modal: { playerId, category } }),
      closeModal: () => set({ modal: null }),

      resetAll: () => set((s) => ({
        phase: "setup",
        variants: defaultVariants,
        players: defaultPlayers(),
        scores: {},
        activePlayerId: "",
        dice: initialDice,
        rollsLeft: 3,
        winnerId: null,
        modal: null,
        scoreHistory: [],
        lockOrder: [],
        gameMode: s.gameMode,
      })),

      isFinished: () => {
        const { players, scores, variants } = get();
        const categories = getCategories(variants);
        return players.every((p) =>
          categories.every((cat) => scores[p.id]?.[cat] !== undefined)
        );
      },
    }),
    {
      name: "generala-v2-store",
      version: 6,
    }
  )
);

function pickDefaultColor(i: number) {
  const palette = ["#10b981", "#3b82f6", "#f59e0b", "#ec4899"];
  return palette[i % palette.length];
}
