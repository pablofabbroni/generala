"use client";
import * as React from "react";
import { Card, CardContent } from "@/components/ui/Card";
import type { Player, ScoresByPlayer, Variants } from "@/types/game";
import { PlayerBadge } from "@/components/common/PlayerBadge";
import { bonus63, totalForPlayer } from "@/lib/scoring";
import { Crown } from "lucide-react";

export const TotalsBar = React.memo(function TotalsBar({ players, scores, variants }: { players: Player[]; scores: ScoresByPlayer; variants: Variants }) {
  const totals = players.map((p) => ({
    player: p,
    total: totalForPlayer(scores[p.id] ?? {}, variants),
    hasBonus: bonus63(scores[p.id] ?? {}, variants) > 0,
  }));
  const maxTotal = Math.max(0, ...totals.map((t) => t.total));

  return (
    <Card className="border-white/10 bg-zinc-950/75 backdrop-blur-xl shadow-2xl overflow-hidden">
      <CardContent className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-black uppercase tracking-[0.22em] text-white/45">
            Marcador Total
          </div>
          <div className="h-px flex-1 mx-3 bg-white/10" />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {totals.map(({ player, total, hasBonus }) => {
            const isLeader = maxTotal > 0 && total === maxTotal;
            return (
              <div
                key={player.id}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/45 px-4 py-3 shadow-md"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isLeader && <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                  <PlayerBadge name={player.name} color={player.color} />
                </div>
                <div className="flex items-center gap-2">
                  {hasBonus && (
                    <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-black text-emerald-400">
                      +35
                    </span>
                  )}
                  <div className="text-xl font-black tabular-nums text-amber-400 text-glow-amber">
                    {total}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
});
