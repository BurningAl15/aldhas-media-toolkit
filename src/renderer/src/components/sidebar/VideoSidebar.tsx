import React, { useState, useEffect } from 'react';
import { FolderOpen, Settings, Film, Zap, Layers, Volume2, Monitor } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig, VideoOptions } from '../../../../shared/types';

interface VideoSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
    setCanExport: (canExport: boolean) => void;
}

export function VideoSidebar({ destination, setDestination, onExportReady, setCanExport }: VideoSidebarProps) {
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);

    useEffect(() => {
        setCanExport(jobs.length > 0 && !!destination);
    }, [jobs.length, destination, setCanExport]);

    // Video State
    const [format, setFormat] = useState<'mp4' | 'webm' | 'gif'>('mp4');
    const [bitrate, setBitrate] = useState('2000k'); // Default medium
    const [fps, setFps] = useState<number>(30); // Default target 30, or 0/null for auto
    const [scale, setScale] = useState<number>(1.0);
    const [removeAudio, setRemoveAudio] = useState(false);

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

            const videoOptions: VideoOptions = {
                format,
                bitrate,
                fps: fps > 0 ? fps : undefined,
                scale: scale !== 1.0 ? scale : undefined,
                removeAudio
            };

            const config: BatchConfig = {
                id: crypto.randomUUID(),
                destinationFolder: destination,
                targetPresets: [], // Video module doesn't use presets yet
                globalOutput: {
                    format: 'auto', // Ignored by video worker
                    quality: 80,
                    removeMetadata: false,
                    filenamePattern: '{name}_v',
                    maintainTransparency: false
                },
                videoOptions,
                strategy: 'overwrite',
                concurrency: 1
            };

            await startProcessing(config);
        });
    }, [destination, jobs, format, bitrate, fps, scale, removeAudio]);

    return (
        <div className="flex-1 p-6 space-y-8 overflow-y-auto">
            {/* Destination - Consistent UI */}
            <section>
                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                    Output Folder
                </h3>
                <button
                    type="button"
                    aria-label={destination ? 'Change output folder' : 'Choose output folder'}
                    onClick={handleSelectFolder}
                    className="group w-full text-left p-4 bg-black/40 hover:bg-black/60 border border-white/5 hover:border-white/20 rounded-xl transition-all relative overflow-hidden active:scale-95 shadow-inner focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex items-center gap-3 relative z-10">
                        <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:text-indigo-300 transition-colors shadow-lg shadow-indigo-900/10">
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
                </button>
            </section>

            {/* Config Sections */}
            <section className="space-y-6">

                {/* Quick Actions / Presets */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Zap size={12} /> Quick Presets
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                        {/* High Quality */}
                        <button
                            onClick={() => {
                                setFormat('mp4');
                                setBitrate('5000k');
                                setScale(1.0);
                                setRemoveAudio(false);
                            }}
                            className={`
                                p-3 rounded-xl flex items-center gap-3 transition-all text-left group border
                                ${bitrate === '5000k' && scale === 1.0 && format === 'mp4'
                                    ? 'bg-emerald-500/10 border-emerald-500/50 shadow-lg shadow-emerald-500/10'
                                    : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/20'}
                            `}
                        >
                            <div className={`
                                w-10 h-10 rounded-lg flex items-center justify-center transition-colors
                                ${bitrate === '5000k' && scale === 1.0 && format === 'mp4'
                                    ? 'bg-emerald-500 text-white shadow-md'
                                    : 'bg-emerald-500/10 text-emerald-400 group-hover:scale-110 border border-emerald-500/20'}
                            `}>
                                <Monitor size={20} />
                            </div>
                            <div>
                                <div className={`font-medium ${bitrate === '5000k' && scale === 1.0 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>High Quality</div>
                                <div className="text-xs text-zinc-500">Original scale, 5000k bitrate, Keep Audio</div>
                            </div>
                        </button>

                        {/* Balanced */}
                        <button
                            onClick={() => {
                                setFormat('mp4');
                                setBitrate('2500k');
                                setScale(1.0);
                                setRemoveAudio(false);
                            }}
                            className={`
                                p-3 rounded-xl flex items-center gap-3 transition-all text-left group border
                                ${bitrate === '2500k' && scale === 1.0 && format === 'mp4'
                                    ? 'bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10'
                                    : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/20'}
                            `}
                        >
                            <div className={`
                                w-10 h-10 rounded-lg flex items-center justify-center transition-colors
                                ${bitrate === '2500k' && scale === 1.0 && format === 'mp4'
                                    ? 'bg-blue-500 text-white shadow-md'
                                    : 'bg-blue-500/10 text-blue-400 group-hover:scale-110 border border-blue-500/20'}
                            `}>
                                <Layers size={20} />
                            </div>
                            <div>
                                <div className={`font-medium ${bitrate === '2500k' && scale === 1.0 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>Balanced (Web)</div>
                                <div className="text-xs text-zinc-500">Original scale, 2500k bitrate, MP4</div>
                            </div>
                        </button>

                        {/* Potato / Max */}
                        <button
                            onClick={() => {
                                setFormat('mp4');
                                setBitrate('1000k');
                                setScale(0.75); // Downscale slightly
                                setRemoveAudio(false);
                            }}
                            className={`
                                p-3 rounded-xl flex items-center gap-3 transition-all text-left group border
                                ${bitrate === '1000k' && scale === 0.75 && format === 'mp4'
                                    ? 'bg-amber-500/10 border-amber-500/50 shadow-lg shadow-amber-500/10'
                                    : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/20'}
                            `}
                        >
                            <div className={`
                                w-10 h-10 rounded-lg flex items-center justify-center transition-colors
                                ${bitrate === '1000k' && scale === 0.75 && format === 'mp4'
                                    ? 'bg-amber-500 text-white shadow-md'
                                    : 'bg-amber-500/10 text-amber-400 group-hover:scale-110 border border-amber-500/20'}
                            `}>
                                <Zap size={20} />
                            </div>
                            <div>
                                <div className={`font-medium ${bitrate === '1000k' && scale === 0.75 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>Maximum Optimization</div>
                                <div className="text-xs text-zinc-500">75% scale, 1000k bitrate, MP4</div>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Format Selection */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Layers size={12} /> Format
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                        {['mp4', 'webm', 'gif'].map((fmt) => (
                            <button
                                key={fmt}
                                type="button"
                                aria-pressed={format === fmt}
                                onClick={() => setFormat(fmt as any)}
                                className={`
                                    py-2 px-3 rounded-lg border text-xs font-medium uppercase transition-all
                                    ${format === fmt
                                        ? 'bg-indigo-500/20 border-indigo-500 text-indigo-200 shadow-lg shadow-indigo-500/10'
                                        : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10'}
                                `}
                            >
                                {fmt}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Bitrate / Quality */}
                <div>
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-2">
                            <Zap size={12} /> Quality (Bitrate)
                        </h3>
                    </div>
                    <select
                        aria-label="Video output bitrate"
                        value={bitrate}
                        onChange={(e) => setBitrate(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-indigo-500/50 appearance-none cursor-pointer"
                    >
                        <option value="5000k">High (5000k) - 1080p source</option>
                        <option value="2500k">Medium (2500k) - Web Safe</option>
                        <option value="1000k">Low (1000k) - Compact</option>
                        <option value="500k">Potato (500k)</option>
                    </select>
                </div>

                {/* Advanced: FPS & Audio */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Settings size={12} /> Advanced
                    </h3>

                    <div className="space-y-3">
                        {/* Audio Toggle */}
                        <button
                            type="button"
                            role="switch"
                            aria-label="Keep source audio"
                            aria-checked={!removeAudio}
                            onClick={() => setRemoveAudio(!removeAudio)}
                            className="w-full text-left flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors focus-visible:ring-2 focus-visible:ring-blue-400"
                        >
                            <span className="text-sm text-zinc-300 flex items-center gap-2">
                                <Volume2 size={14} className={removeAudio ? 'text-zinc-600' : 'text-zinc-300'} />
                                {removeAudio ? 'Audio Removed' : 'Keep Audio'}
                            </span>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${!removeAudio ? 'bg-indigo-500 border-indigo-500' : 'border-zinc-600'}`}>
                                {!removeAudio && <Zap size={10} className="text-white bg-transparent" />}
                            </div>
                        </button>

                        {/* Scale */}
                        <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-sm text-zinc-300 flex items-center gap-2"><Monitor size={14} /> Scale</span>
                                <span className="text-xs text-zinc-500">{scale * 100}%</span>
                            </div>
                            <input
                                aria-label="Video output scale"
                                type="range"
                                min="0.25"
                                max="1.0"
                                step="0.25"
                                value={scale}
                                onChange={(e) => setScale(Number(e.target.value))}
                                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:accent-indigo-400"
                            />
                        </div>
                    </div>
                </div>

            </section>
        </div>
    );
}
