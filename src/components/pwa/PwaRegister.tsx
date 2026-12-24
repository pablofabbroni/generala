"use client";

import * as React from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "generala-pwa-install-dismissed-v1";

export function PwaRegister() {
    const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
    const [showIosHint, setShowIosHint] = React.useState(false);
    const [dismissed, setDismissed] = React.useState(true);

    React.useEffect(() => {
        // Registrar Service Worker para habilitar instalación PWA
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
                // Ignorar en entornos sin soporte SW
            });
        }

        // Si ya está corriendo como app instalada (standalone), no mostrar banner
        const isStandalone =
            window.matchMedia?.("(display-mode: standalone)")?.matches ||
            (window.navigator as unknown as { standalone?: boolean }).standalone === true;
        if (isStandalone) return;

        const wasDismissed = localStorage.getItem(DISMISS_KEY) === "1";
        setDismissed(wasDismissed);

        const handleBeforeInstall = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e as BeforeInstallPromptEvent);
        };

        const handleAppInstalled = () => {
            setDeferredPrompt(null);
            setShowIosHint(false);
            setDismissed(true);
        };

        window.addEventListener("beforeinstallprompt", handleBeforeInstall);
        window.addEventListener("appinstalled", handleAppInstalled);

        // Detectar Safari en iOS para mostrar instrucción de instalación manual
        const ua = window.navigator.userAgent;
        const isIos = /iPad|iPhone|iPod/.test(ua);
        const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
        if (isIos && isSafari && !wasDismissed) {
            setShowIosHint(true);
        }

        return () => {
            window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
            window.removeEventListener("appinstalled", handleAppInstalled);
        };
    }, []);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
            setDeferredPrompt(null);
        }
    };

    const handleDismiss = () => {
        setDismissed(true);
        setShowIosHint(false);
        setDeferredPrompt(null);
        try {
            localStorage.setItem(DISMISS_KEY, "1");
        } catch {
            // ignore
        }
    };

    if (dismissed || (!deferredPrompt && !showIosHint)) return null;

    return (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-1.5rem)] max-w-md">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-zinc-950/95 px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.8)] backdrop-blur-xl">
                <div className="flex items-center gap-3 min-w-0">
                    <img
                        src="/icons/icon-192.png"
                        alt="Generala Club"
                        className="h-10 w-10 rounded-xl border border-amber-500/30 shrink-0"
                    />
                    <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-wider text-white truncate">
                            Instalar Generala Club
                        </p>
                        {showIosHint ? (
                            <p className="text-[11px] text-white/60 leading-snug flex items-center gap-1 flex-wrap">
                                Tocá <Share className="inline h-3 w-3 text-amber-400" /> y elegí{" "}
                                <span className="text-amber-300 font-bold">Agregar a inicio</span>
                            </p>
                        ) : (
                            <p className="text-[11px] text-white/55 truncate">
                                Jugá a pantalla completa como app nativa
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    {deferredPrompt && (
                        <button
                            type="button"
                            onClick={handleInstallClick}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-[10px] font-black uppercase tracking-widest text-black hover:bg-amber-400 transition-colors active:scale-95"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Instalar
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleDismiss}
                        aria-label="Cerrar aviso de instalación"
                        className="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );
}

