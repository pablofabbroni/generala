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
        "group relative w-full rounded-lg sm:rounded-xl border px-1.5 py-1.5 sm:px-2 sm:py-1.5 text-xs sm:text-sm transition-all duration-150 touch-manipulation",
        isPreview
          ? isPreviewZero
            ? "border-dashed border-rose-400/35 bg-rose-500/[0.06] text-rose-300/75 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer active:scale-95"
            : "border-amber-400/75 bg-amber-500/15 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.2)] hover:bg-amber-500/25 cursor-pointer active:scale-95"
          : filled
            ? isScratched
              ? "border-white/10 bg-black/35 text-rose-400/70"
              : "border-white/15 bg-white/[0.08] text-white"
            : "border-white/10 bg-black/20 text-white/35 hover:bg-white/10 hover:border-white/25 hover:text-white active:scale-95",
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
      <div className="flex items-center justify-center gap-0.5 leading-none min-h-[1.15rem]">
        {isPreview ? (
          isPreviewZero ? (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold">
              <X className="h-2.5 w-2.5" />0
            </span>
          ) : (
            <span className="tabular-nums font-black text-amber-300">+{value}</span>
          )
        ) : isScratched ? (
          <span className="text-[11px] font-black">✕</span>
        ) : filled ? (
          <span className="tabular-nums font-black tracking-tight">{value}</span>
        ) : (
          <span className="text-[11px] font-bold opacity-50 group-hover:opacity-100">+</span>
        )}
      </div>

      {editable && filled && !isPreview && (
        <Pencil className="pointer-events-none absolute right-1 top-1 h-2.5 w-2.5 text-amber-400/0 group-hover:text-amber-400/80 transition-colors" />
      )}
    </button>
  );
}
