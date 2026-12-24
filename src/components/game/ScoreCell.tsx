"use client";
import { cn } from "@/lib/utils";
import { Pencil, X } from "lucide-react";

export function ScoreCell({
  value,
  onClick,
  color,
  isPreview = false,
  editable = false,
}: {
  value: number | undefined;
  onClick: () => void;
  color: string;
  isPreview?: boolean;
  editable?: boolean;
}) {
  const filled = value !== undefined;
  const isScratched = filled && !isPreview && value === 0;
  const isPreviewZero = isPreview && value === 0;
  const isClickable = editable || !filled || isPreview;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!isClickable}
      className={cn(
        "group relative w-full min-w-[4rem] rounded-xl border px-2.5 py-2 text-sm transition-all duration-200",
        isPreview
          ? isPreviewZero
            ? "border-dashed border-rose-400/35 bg-rose-500/[0.06] text-rose-300/75 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer active:scale-95"
            : "border-amber-400/70 bg-amber-500/15 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)] hover:bg-amber-500/25 cursor-pointer active:scale-95"
          : filled
            ? isScratched
              ? "border-white/10 bg-black/30 text-rose-400/70"
              : "border-white/15 bg-white/[0.08] text-white shadow-sm"
            : "border-white/10 bg-black/15 text-white/35 hover:bg-white/10 hover:border-white/25 hover:text-white active:scale-95",
        editable && filled && !isPreview && "hover:border-amber-400/45 hover:bg-white/15 cursor-pointer"
      )}
      style={filled && !isPreview && !isScratched ? { borderLeftColor: color, borderLeftWidth: "3px" } : undefined}
      aria-label={
        filled
          ? isPreview
            ? `Anotar ${value} puntos`
            : `Puntaje ${value}${editable ? " (tocar para editar)" : ""}`
          : "Cargar puntaje"
      }
    >
      <div className="flex items-center justify-center gap-1">
        {isPreview ? (
          isPreviewZero ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold">
              <X className="h-3 w-3" />0
            </span>
          ) : (
            <span className="tabular-nums font-black text-amber-300">+{value}</span>
          )
        ) : isScratched ? (
          <span className="inline-flex items-center justify-center text-xs font-black tracking-widest">
            ✕
          </span>
        ) : filled ? (
          <span className="tabular-nums font-black tracking-tight">{value}</span>
        ) : (
          <span className="text-xs font-bold opacity-50 group-hover:opacity-100">+</span>
        )}
      </div>

      {editable && filled && !isPreview && (
        <Pencil className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 text-amber-400/0 group-hover:text-amber-400/80 transition-colors" />
      )}
    </button>
  );
}
