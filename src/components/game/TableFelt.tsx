"use client";

import * as React from "react";

export function TableFelt({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative min-h-[calc(100vh-4rem)] w-full bg-[#07090b]">
            {/* Ambiente sutil de sala de casino sin duplicar marcos ni desperdiciar espacio en móvil */}
            <div className="pointer-events-none fixed inset-0 -z-10">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(6,78,59,0.28),transparent_65%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,rgba(245,158,11,0.06),transparent_60%)]" />
            </div>
            <div className="relative z-10 w-full px-2 py-2 sm:px-4 sm:py-3 lg:px-5 lg:py-3">
                {children}
            </div>
        </div>
    );
}
