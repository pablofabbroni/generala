"use client";

import * as React from "react";

export function TableFelt({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative min-h-[calc(100vh-4rem)] w-full bg-[#070709] p-2 sm:p-4 lg:p-6">
            {/* Marco de madera de caoba con perfil de bronce */}
            <div className="wood-frame relative min-h-[calc(100vh-5rem)] sm:min-h-[calc(100vh-6rem)] w-full rounded-[1.75rem] sm:rounded-[2.5rem] p-2 sm:p-3">
                {/* Paño verde esmeralda unificado */}
                <div className="casino-felt relative min-h-[calc(100vh-6rem)] sm:min-h-[calc(100vh-7.5rem)] w-full rounded-[1.35rem] sm:rounded-[2rem] overflow-hidden">
                    <div className="casino-vignette absolute inset-0 z-0" />
                    <div className="relative z-10 h-full w-full px-3 py-4 sm:px-6 sm:py-6">
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
}
