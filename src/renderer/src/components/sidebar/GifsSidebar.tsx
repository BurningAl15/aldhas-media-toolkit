import React, { useState, useEffect } from 'react';
import { FolderOpen, Zap, Loader2, Gauge, Palette, Repeat, CheckSquare } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig } from '../../../../shared/types';

interface GifsSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
}

export function GifsSidebar({ destination, setDestination, onExportReady }: GifsSidebarProps) {
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);
    const status = useBatchStore(state => state.status);

    // GIF Specific State
    const [colors, setColors] = useState(128);
    const [dither, setDither] = useState(true);
    const [loop, setLoop] = useState(0); // 0 = infinite
    const [resizePercent, setResizePercent] = useState(100); // Simple resize for now
    const [effort, setEffort] = useState(7); // Default Sharp effort

    const handleSelectFolder = async () => {
        // @ts-ignore
        const path = await window.electron.selectFolder();
        if (path) setDestination(path);
    };

    // Register export function
    useEffect(() => {
        onExportReady(async () => {
            if (jobs.length === 0) return;
            if (!destination) {
                alert('Please select an output folder');
                return;
            }

            const config: BatchConfig = {
                id: crypto.randomUUID(),
                destinationFolder: destination,
                targetPresets: ['original'], // GIFs default to original unless resized
                globalOutput: {
                    format: 'gif',
                    quality: 80,
                    removeMetadata: false,
                    filenamePattern: '{name}_optimized',
                    maintainTransparency: true
                },
                gifOptions: {
                    colors,
                    dither,
                    loop,
                    effort
                },
                strategy: 'overwrite',
                concurrency: 1 // GIFs are heavy, strictly 1 at a time for safety
            };

            await startProcessing(config);
        });
    }, [destination, colors, dither, loop, jobs, startProcessing, onExportReady]);

    const isProcessing = status === 'processing';

    return (
        <div className="flex-1 p-6 space-y-8 overflow-y-auto">
            {/* Destination Section - Shared UI */}
            <section>
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                    Output Folder
                </h3>
                <div
                    onClick={handleSelectFolder}
                    className="group p-4 bg-black/40 hover:bg-black/60 border border-white/5 hover:border-white/20 rounded-xl transition-all cursor-pointer relative overflow-hidden active:scale-95 shadow-inner"
                >
                    <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    <div className="flex items-center gap-3 relative z-10">
                        <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:text-purple-300 transition-colors shadow-lg shadow-purple-900/10">
                            <FolderOpen size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-200 truncate group-hover:text-white transition-colors">
                                {destination ? destination.split('/').pop() : 'Select Folder'}
                            </p>
                            <p className="text-xs text-zinc-500 truncate group-hover:text-zinc-400 transition-colors">
                                {destination || 'No destination set'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* GIF Optimization Controls */}
            <section className="space-y-6">
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Palette size={12} /> Color Palette
                    </h3>
                    <div className="px-1 py-2">
                        <div className="flex justify-between mb-2">
                            <span className="text-xs text-zinc-400">Max Colors</span>
                            <span className="text-xs font-mono text-purple-400 bg-purple-500/10 px-1.5 rounded border border-purple-500/20">{colors}</span>
                        </div>
                        <input
                            type="range"
                            min="2"
                            max="256"
                            step="1"
                            value={colors}
                            onChange={(e) => setColors(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400"
                        />
                        <p className="text-[10px] text-zinc-500 mt-2">Lower colors = smaller file size, but "retro" look.</p>
                    </div>
                </div>

                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Gauge size={12} /> Optimization
                    </h3>

                    {/* Effort Slider */}
                    <div className="px-1 py-2 mb-4">
                        <div className="flex justify-between mb-2">
                            <span className="text-xs text-zinc-400">Compression Effort</span>
                            <span className="text-xs font-mono text-purple-400 bg-purple-500/10 px-1.5 rounded border border-purple-500/20">{effort}</span>
                        </div>
                        <input
                            type="range"
                            min="1"
                            max="10"
                            step="1"
                            value={effort}
                            onChange={(e) => setEffort(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400"
                        />
                        <p className="text-[10px] text-zinc-500 mt-2">Higher = smaller file, but slower export.</p>
                    </div>

                    {/* Dither Toggle */}
                    <div
                        className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10 transition-colors mb-3"
                        onClick={() => setDither(!dither)}
                    >
                        <span className="text-sm text-zinc-300">Dithering</span>
                        <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${dither ? 'bg-purple-500 border-purple-500' : 'border-zinc-600'}`}>
                            {dither && <CheckSquare size={10} className="text-white" />}
                        </div>
                    </div>

                    {/* Loop Toggle */}
                    <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-sm text-zinc-300 flex items-center gap-2"><Repeat size={14} /> Loops</span>
                            <span className="text-xs text-zinc-500">{loop === 0 ? 'Infinite' : `${loop}x`}</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="10"
                            step="1"
                            value={loop}
                            onChange={(e) => setLoop(Number(e.target.value))}
                            className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400"
                        />
                    </div>
                </div>
            </section>
        </div>
    );
}
