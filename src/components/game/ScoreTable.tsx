"use client";
import * as React from "react";
import { Card, CardContent } from "@/components/ui/Card";
import { ScoreCell } from "@/components/game/ScoreCell";
import { getCategories, categoryMeta } from "@/lib/categories";
import { upperSum, bonus63, totalForPlayer } from "@/lib/scoring";
import type { Category, Player, ScoresByPlayer, Variants } from "@/types/game";
import { cn } from "@/lib/utils";
import { CheckCircle2, Crown, Sparkles } from "lucide-react";

const UPPER_SET = new Set<Category>(["ones", "twos", "threes", "fours", "fives", "sixes"]);

export const ScoreTable = React.memo(function ScoreTable({
  players,
  scores,
  variants,
  onCellClick,
  activePlayerId,
  potentialScores = {},
  editable = false,
  currentDiceValues,
}: {
  players: Player[];
  scores: ScoresByPlayer;
  variants: Variants;
  onCellClick: (playerId: string, category: Category) => void;
  activePlayerId?: string;
  potentialScores?: Partial<Record<Category, number>>;
  editable?: boolean;
  currentDiceValues?: number[] | null;
}) {
  const categories = getCategories(variants);
  const upperCategories = categories.filter((c) => UPPER_SET.has(c));
  const lowerCategories = categories.filter((c) => !UPPER_SET.has(c));

  const totals = players.map((p) => totalForPlayer(scores[p.id] ?? {}, variants));
  const maxTotal = Math.max(0, ...totals);

  // Columnas compactas para que hasta 4 jugadores entren sin scroll horizontal en móvil (360px+)
  const labelCol = players.length >= 4 ? "90px" : "104px";
  const gridStyle = {
    gridTemplateColumns: `${labelCol} repeat(${players.length}, minmax(54px, 1fr))`,
  };

  const renderCategoryRow = (cat: Category, rowIdx: number) => (
    <React.Fragment key={cat}>
      <div
        className={cn(
          "px-2.5 sm:px-3 py-1.5 flex items-center border-b border-white/[0.06]",
          rowIdx % 2 === 0 ? "bg-zinc-950/90" : "bg-zinc-900/50"
        )}
      >
        <span className="text-[10px] sm:text-[11px] font-black text-white/90 uppercase tracking-tight leading-tight truncate">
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
              "px-1 py-1 border-b border-white/[0.06] border-l border-white/[0.05] text-center",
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
    <Card className="flex flex-col overflow-hidden border-white/10 bg-zinc-950/85 shadow-2xl lg:max-h-full">
      {/* Encabezado compacto + resumen de dados actuales en móvil cuando scrolleás a anotar */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-white/[0.03] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-black text-white uppercase italic tracking-tight truncate">
            {editable ? "Anotador" : "Planilla"}
          </span>
          {editable && (
            <span className="text-[9px] font-bold uppercase tracking-wider text-white/45 hidden sm:inline">
              · Tocá cualquier casilla
            </span>
          )}
        </div>

        {/* En móvil, mostrar los 5 dados obtenidos justo arriba de la planilla al anotar */}
        {currentDiceValues && currentDiceValues.length === 5 && (
          <div className="flex lg:hidden items-center gap-1">
            {currentDiceValues.map((val, i) => (
              <span
                key={i}
                className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-100 text-zinc-950 text-xs font-black shadow-sm"
              >
                {val}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Cuerpo scrolleable internamente solo en pantallas muy bajitas en PC */}
      <CardContent className="p-0 overflow-y-auto scrollbar-hide flex-1">
        <div className="grid w-full" style={gridStyle}>
          {/* Encabezado de Jugadores */}
          <div className="sticky top-0 z-20 px-2.5 sm:px-3 py-2 text-[9px] font-black uppercase tracking-[0.18em] text-white/45 border-b border-white/10 bg-zinc-950 flex items-center">
            Números
          </div>
          {players.map((p) => (
            <div
              key={p.id}
              className={cn(
                "sticky top-0 z-20 px-1 py-2 border-b border-white/10 border-l border-white/5 transition-colors",
                p.id === activePlayerId ? "bg-amber-950/90" : "bg-zinc-950"
              )}
            >
              <div className="flex flex-col items-center gap-0.5 text-center">
                <div
                  className="h-5 w-5 sm:h-6 sm:w-6 rounded-md flex items-center justify-center font-black text-[10px] text-white shadow-sm"
                  style={{ backgroundColor: p.color }}
                >
                  {p.name?.[0]?.toUpperCase() || "J"}
                </div>
                <span className="text-[9px] sm:text-[10px] font-black text-white uppercase truncate max-w-[54px] sm:max-w-[72px]">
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
              <div className="px-2.5 sm:px-3 py-1.5 flex items-center gap-1 border-b border-amber-500/20 bg-amber-950/35">
                <Sparkles className="h-3 w-3 text-amber-400 shrink-0" />
                <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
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
                    className="px-1.5 py-1.5 border-b border-amber-500/20 border-l border-white/5 bg-amber-500/[0.05] flex flex-col justify-center gap-1"
                  >
                    {achieved ? (
                      <div className="flex items-center justify-center gap-0.5 text-[10px] font-black text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>+35</span>
                      </div>
                    ) : (
                      <>
                        <div className="text-center text-[9px] font-black tabular-nums text-amber-200/80 leading-none">
                          {sum}/63
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-black/60">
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
          <div className="col-span-full px-2.5 sm:px-3 py-1 bg-white/[0.03] border-b border-white/10 text-[9px] font-black uppercase tracking-[0.2em] text-white/40">
            Juegos Mayores
          </div>

          {/* Sección Inferior */}
          {lowerCategories.map((cat, idx) => renderCategoryRow(cat, idx))}
        </div>
      </CardContent>

      {/* Pie Integrado de Totales (ahorra espacio vertical en PC y móvil) */}
      <div className="grid w-full border-t border-amber-500/25 bg-black/75 shrink-0" style={gridStyle}>
        <div className="px-2.5 sm:px-3 py-2.5 flex items-center text-[10px] font-black uppercase tracking-[0.18em] text-amber-400">
          Total
        </div>
        {players.map((p, idx) => {
          const total = totals[idx];
          const isLeader = maxTotal > 0 && total === maxTotal;
          return (
            <div
              key={p.id}
              className={cn(
                "px-1 py-2.5 border-l border-white/5 flex items-center justify-center gap-1",
                p.id === activePlayerId && "bg-amber-500/10"
              )}
            >
              {isLeader && <Crown className="h-3 w-3 text-amber-400 shrink-0" />}
              <span className="text-base sm:text-lg font-black tabular-nums text-amber-400 text-glow-amber leading-none">
                {total}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
});
