import React, { useState, useRef } from 'react';
import { Sliders, Zap, Loader2 } from 'lucide-react';
import { useBatchStore } from '../store/useBatchStore';
import { ModuleSelector } from './sidebar/ModuleSelector';
import { ImagesSidebar } from './sidebar/ImagesSidebar';
import { GifsSidebar } from './sidebar/GifsSidebar';
import { VideoSidebar } from './sidebar/VideoSidebar';
import { AudioSidebar } from './sidebar/AudioSidebar';
import { SecurePackSidebar } from './sidebar/SecurePackSidebar';

export function Sidebar() {
    const jobs = useBatchStore(state => state.jobs);
    const activeModule = useBatchStore(state => state.activeModule);
    const status = useBatchStore(state => state.status);

    // Shared state between modules (like destination)
    const [destination, setDestination] = useState<string | null>(null);
    const [canExport, setCanExport] = useState(false);

    // We use a ref to store the current export function of the active module
    const exportRef = useRef<(() => Promise<void>) | null>(null);

    const isProcessing = status === 'processing';

    const handleExportClick = () => {
        if (exportRef.current) {
            exportRef.current();
        }
    };

    return (
            <aside className="w-80 h-full bg-zinc-900/60 backdrop-blur-xl border-r border-white/5 flex flex-col z-20 shadow-2xl relative" aria-label="Image Prep controls">
            {/* Header */}
            <div
                className="h-14 border-b border-white/5 flex items-center pl-24 pr-6 gap-3 bg-gradient-to-r from-transparent to-white/5 select-none"
                style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
            >
                <div className="p-1.5 bg-gradient-to-br from-pink-500 to-violet-600 rounded-lg shadow-lg shadow-pink-500/20">
                    <Sliders size={18} className="text-white" />
                </div>
                <h1 className="font-bold text-lg bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
                    Image Prep
                </h1>
            </div>

            {/* Module Selector (Tabs) */}
            <ModuleSelector />

            {/* Dynamic Content based on Active Module */}
            {activeModule === 'image' && (
                <ImagesSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'gif' && (
                <GifsSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'video' && (
                <VideoSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'audio' && (
                <AudioSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'secure' && (
                <SecurePackSidebar />
            )}

            {/* Footer / Action (Hidden for SecurePack which has its own) */}
            {activeModule !== 'secure' && (
                <div className="p-6 border-t border-white/5 bg-black/20 backdrop-blur-md">
                    <button
                        onClick={handleExportClick}
                        disabled={isProcessing || !canExport}
                        aria-label={isProcessing ? 'Processing files' : `Export ${jobs.length} items`}
                        className={`
                        w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-xl transition-all duration-300
                        ${isProcessing || !canExport
                                ? 'bg-zinc-800/50 text-zinc-600 cursor-not-allowed border border-white/5'
                                : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:scale-[1.02] active:scale-[0.98] text-white shadow-blue-500/20 hover:shadow-blue-500/40 border border-white/10'
                            }
                    `}
                    >
                        {isProcessing ? (
                            <>
                                <Loader2 size={20} className="animate-spin" />
                                <span>Processing...</span>
                            </>
                        ) : (
                            <>
                                <Zap size={20} className={canExport ? 'fill-yellow-300 text-yellow-100' : ''} />
                                <span>Export {jobs.length > 0 ? `${jobs.length} Items` : ''}</span>
                            </>
                        )}
                    </button>
                </div>
            )}
        </aside>
    );
}
