"use client";
import * as React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { ScoreCell } from "@/components/game/ScoreCell";
import { getCategories, categoryMeta } from "@/lib/categories";
import { upperSum, bonus63 } from "@/lib/scoring";
import type { Category, Player, ScoresByPlayer, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { CheckCircle2, Sparkles } from "lucide-react";

const UPPER_SET = new Set<Category>(["ones", "twos", "threes", "fours", "fives", "sixes"]);

export const ScoreTable = React.memo(function ScoreTable({
  players,
  scores,
  variants,
  onCellClick,
  activePlayerId,
  potentialScores = {},
  editable = false,
}: {
  players: Player[];
  scores: ScoresByPlayer;
  variants: Variants;
  onCellClick: (playerId: string, category: Category) => void;
  activePlayerId?: string;
  potentialScores?: Partial<Record<Category, number>>;
  editable?: boolean;
}) {
  const categories = getCategories(variants);
  const upperCategories = categories.filter((c) => UPPER_SET.has(c));
  const lowerCategories = categories.filter((c) => !UPPER_SET.has(c));

  const gridStyle = {
    gridTemplateColumns: `118px repeat(${players.length}, minmax(74px, 1fr))`,
    minWidth: `${118 + players.length * 74}px`,
  };

  const renderCategoryRow = (cat: Category, rowIdx: number) => (
    <React.Fragment key={cat}>
      <div
        className={cn(
          "sticky left-0 z-20 px-3.5 py-2.5 flex items-center border-b border-white/[0.07] bg-zinc-950/90 backdrop-blur-md",
          rowIdx % 2 === 0 ? "bg-zinc-950/95" : "bg-zinc-950/85"
        )}
      >
        <span className="text-[11px] font-black text-white/90 uppercase tracking-tight leading-tight">
          {categoryMeta[cat].label}
        </span>
      </div>
      {players.map((p) => {
        const score = scores[p.id]?.[cat];
        const isPreview = p.id === activePlayerId && score === undefined && potentialScores[cat] !== undefined;
        const value = isPreview ? potentialScores[cat] : score;

        return (
          <div
            key={p.id}
            className={cn(
              "px-1.5 py-1.5 border-b border-white/[0.07] border-l border-white/[0.05] text-center transition-colors",
              p.id === activePlayerId
                ? "bg-amber-500/[0.09]"
                : rowIdx % 2 === 0
                  ? "bg-white/[0.02]"
                  : "bg-transparent"
            )}
          >
            <ScoreCell
              value={value}
              onClick={() => onCellClick(p.id, cat)}
              color={p.color}
              isPreview={isPreview}
              editable={editable}
            />
          </div>
        );
      })}
    </React.Fragment>
  );

  return (
    <Card className="overflow-hidden border-white/10 bg-zinc-950/75 backdrop-blur-xl shadow-2xl">
      <CardHeader className="py-3.5 px-4 border-b border-white/10 bg-white/[0.03]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.24em] text-amber-400/70">
              {editable ? "Anotador Manual" : "Planilla Oficial"}
            </div>
            <div className="text-base font-black text-white uppercase italic tracking-tight">
              Hoja de Puntuación
            </div>
          </div>
          {editable && (
            <span className="rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-widest text-white/55">
              Tocá para anotar o editar
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-hide">
          <div className="grid" style={gridStyle}>
            {/* Encabezado de Jugadores */}
            <div className="sticky left-0 z-20 px-3.5 py-3 text-[9px] font-black uppercase tracking-[0.2em] text-white/40 border-b border-white/10 bg-zinc-950/95 flex items-center">
              Números
            </div>
            {players.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "px-1.5 py-2.5 border-b border-white/10 border-l border-white/5 transition-colors",
                  p.id === activePlayerId ? "bg-amber-500/20" : "bg-white/[0.03]"
                )}
              >
                <div className="flex flex-col items-center gap-1 text-center">
                  <div
                    className="h-7 w-7 rounded-lg flex items-center justify-center font-black text-xs text-white shadow-md"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.name?.[0]?.toUpperCase() || "J"}
                  </div>
                  <span className="text-[10px] font-black text-white uppercase truncate max-w-[70px]">
                    {p.name}
                  </span>
                </div>
              </div>
            ))}

            {/* Sección Superior (1–6) */}
            {upperCategories.map((cat, idx) => renderCategoryRow(cat, idx))}

            {/* Fila de Progreso de Bonus 63 */}
            {variants.upperBonus63 && (
              <>
                <div className="sticky left-0 z-20 px-3.5 py-2.5 flex items-center gap-1.5 border-b border-amber-500/20 bg-amber-950/35">
                  <Sparkles className="h-3 w-3 text-amber-400 shrink-0" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                    Bonus 63
                  </span>
                </div>
                {players.map((p) => {
                  const sum = upperSum(scores[p.id] ?? {});
                  const achieved = bonus63(scores[p.id] ?? {}, variants) > 0;
                  const pct = Math.min(100, Math.round((sum / 63) * 100));
                  return (
                    <div
                      key={p.id}
                      className="px-2 py-2 border-b border-amber-500/20 border-l border-white/5 bg-amber-500/[0.05] flex flex-col justify-center gap-1"
                    >
                      {achieved ? (
                        <div className="flex items-center justify-center gap-1 text-[11px] font-black text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>+35</span>
                        </div>
                      ) : (
                        <>
                          <div className="text-center text-[10px] font-black tabular-nums text-amber-200/80">
                            {sum}/63
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {/* Separador de Juegos Mayores */}
            <div className="col-span-full px-3.5 py-1.5 bg-white/[0.03] border-b border-white/10 text-[9px] font-black uppercase tracking-[0.22em] text-white/40">
              Juegos Mayores
            </div>

            {/* Sección Inferior */}
            {lowerCategories.map((cat, idx) => renderCategoryRow(cat, idx))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
});
