
import React, { useState, useEffect } from 'react';
import { FolderOpen, Zap, Loader2, Gauge, Palette, Repeat, CheckSquare, Plus, Trash2, Image as ImageIcon, ImagePlus, Film, Download } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig, GifCreationConfig } from '../../../../shared/types';
import { toast } from 'sonner';
import { mediaUrl } from '../../utils/mediaUrl';
import { useLocale } from '../../i18n';

interface GifsSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
    setCanExport: (canExport: boolean) => void;
}

type Mode = 'optimize' | 'create' | 'extract';
export function GifsSidebar({ destination, setDestination, onExportReady, setCanExport }: GifsSidebarProps) {
    const { t } = useLocale();
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);
    const status = useBatchStore(state => state.status);

    // Global State
    const activeModule = useBatchStore(state => state.activeModule);
    const gifMode = useBatchStore(state => state.gifMode);
    const setGifMode = useBatchStore(state => state.setGifMode);
    const gifCreateImages = useBatchStore(state => state.gifCreateImages);
    const setGifCreateImages = useBatchStore(state => state.setGifCreateImages);
    const addGifCreateImages = useBatchStore(state => state.addGifCreateImages);
    const gifExtractPath = useBatchStore(state => state.gifExtractPath);
    const setGifExtractPath = useBatchStore(state => state.setGifExtractPath);

    // Local State (Settings only)
    // --- Optimize State ---
    const [colors, setColors] = useState(128);
    const [dither, setDither] = useState(true);
    const [loop, setLoop] = useState(0); // 0 = infinite
    const [effort, setEffort] = useState(7);

    // --- Create Details (Settings) ---
    const [createFps, setCreateFps] = useState(10);
    const [createWidth, setCreateWidth] = useState<number | undefined>(undefined);
    const [createLoop, setCreateLoop] = useState(0);
    const [isCreating, setIsCreating] = useState(false);

    // --- Extract Details (Settings) ---
    const [extractFormat, setExtractFormat] = useState<'png' | 'jpg'>('png');
    const [isExtracting, setIsExtracting] = useState(false);

    // --- Handlers ---

    const handleSelectFolder = async () => {
        // @ts-ignore
        const path = await window.electron.selectFolder();
        if (path) setDestination(path);
    };

    // Validation Effect
    useEffect(() => {
        let isValid = false;
        if (gifMode === 'optimize') {
            isValid = jobs.length > 0 && !!destination;
        } else if (gifMode === 'create') {
            isValid = gifCreateImages.length >= 2 && !!destination;
        } else if (gifMode === 'extract') {
            isValid = !!gifExtractPath && !!destination;
        }
        setCanExport(isValid);
    }, [gifMode, jobs.length, destination, gifCreateImages.length, gifExtractPath, setCanExport]);

    // Optimize Export Registration
    useEffect(() => {
        if (gifMode === 'optimize') {
            onExportReady(async () => {
                if (jobs.length === 0) return;
                if (!destination) {
                    toast.error(t('Choose an output folder first.'));
                    return;
                }

                const config: BatchConfig = {
                    id: crypto.randomUUID(),
                    destinationFolder: destination,
                    targetPresets: ['original'],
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
                    concurrency: 1
                };

                await startProcessing(config);
            });
        } else {
            // In other modes, the main "Export" button is disabled or repurposed?
            // Actually, the main button calls this exportRef. We can repurpose it or hide it.
            // For now, we'll make the main button trigger the action for Create/Extract too?
            // OR we can add specific buttons in the UI for Create/Extract and leave the main one for "Batch".
            // Let's hook the main button to the relevant action.
            onExportReady(async () => {
                if (gifMode === 'create') {
                    await handleCreateGif();
                } else if (gifMode === 'extract') {
                    await handleExtractFrames();
                }
            });
        }
    }, [destination, colors, dither, loop, effort, jobs, gifMode, gifCreateImages, createFps, createWidth, createLoop, gifExtractPath, extractFormat, t]);


    // --- Create Logic ---
    const handleAddImages = async () => {
        // @ts-ignore
        const paths = await window.electron.invoke('select-files');
        if (paths && paths.length > 0) {
            addGifCreateImages(paths);
        }
    };

    const handleCreateGif = async () => {
        if (gifCreateImages.length < 2) {
                toast.error(t('Choose at least two images to create a GIF.'));
            return;
        }
        if (!destination) {
            toast.error(t('Choose an output folder first.'));
            return;
        }

        const config: BatchConfig = {
            id: crypto.randomUUID(),
            destinationFolder: destination,
            targetPresets: [],
            globalOutput: {
                format: 'gif',
                quality: 80,
                removeMetadata: false,
                maintainTransparency: true,
                filenamePattern: 'animation'
            },
            gifCreation: {
                fps: createFps,
                repeat: createLoop,
                width: createWidth,
                quality: 80
            },
            strategy: 'overwrite',
            concurrency: 1
        };

        const job: any = { // Using any temporarily if ImageJob update hasn't propagated or to avoid strict type issues in this file
            id: crypto.randomUUID(),
            sourcePath: gifCreateImages[0],
            sourcePaths: gifCreateImages,
            type: 'gif',
            jobType: 'create',
            status: 'pending',
            originalMetadata: { width: 0, height: 0, sizeBytes: 0, format: 'mixed', hasTransparency: false }
        };

        // Unified Pipeline: Add job to store and start processing
        useBatchStore.getState().clearBatch();
        useBatchStore.getState().addJob(job);
        await startProcessing(config);
    };

    // --- Extract Logic ---
    const handleSelectGifToExtract = async () => {
        // @ts-ignore
        const path = await window.electron.invoke('dialog:openFile', { filters: [{ name: 'GIF', extensions: ['gif'] }] });
        if (path) setGifExtractPath(path);
    };

    const handleExtractFrames = async () => {
        if (!gifExtractPath) {
            toast.error(t('Choose a GIF first.'));
            return;
        }
        if (!destination) {
            toast.error(t('Choose an output folder first.'));
            return;
        }

        const config: BatchConfig = {
            id: crypto.randomUUID(),
            destinationFolder: destination,
            targetPresets: [],
            globalOutput: {
                format: extractFormat,
                quality: 100,
                removeMetadata: false,
                maintainTransparency: true,
                filenamePattern: 'frame'
            },
            strategy: 'overwrite',
            concurrency: 1
        };

        const job: any = {
            id: crypto.randomUUID(),
            sourcePath: gifExtractPath,
            type: 'gif',
            jobType: 'extract',
            status: 'pending',
            originalMetadata: { width: 0, height: 0, sizeBytes: 0, format: 'gif', hasTransparency: true }
        };

        useBatchStore.getState().clearBatch();
        useBatchStore.getState().addJob(job);
        await startProcessing(config);
    };


    return (
        <div className="flex-1 flex flex-col min-h-0">
            {/* Mode Switcher */}
            <div className="p-4 pb-0">
                <div className="p-1 bg-black/40 rounded-xl flex gap-1 border border-white/5">
                {([
                    { id: 'optimize', label: t('Optimize GIF'), icon: <Gauge size={13} aria-hidden="true" /> },
                    { id: 'create', label: t('Create GIF'), icon: <ImagePlus size={13} aria-hidden="true" /> },
                    { id: 'extract', label: t('Extract GIF frames'), icon: <Film size={13} aria-hidden="true" /> },
                ] as const).map(({ id, label, icon }) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={gifMode === id}
                            onClick={() => setGifMode(id)}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${gifMode === id
                                ? 'bg-purple-600/20 text-purple-300 shadow-sm border border-purple-500/20'
                                : 'text-zinc-500 hover:text-zinc-300'
                                }`}
                        >
                            {icon}<span>{label}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 p-6 space-y-8 overflow-y-auto custom-scrollbar">

                {/* Shared Output Folder */}
                <section>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        {t('Output folder')}
                    </h3>
                    <button
                        type="button"
                        aria-label={destination ? t('Change output folder') : t('Choose output folder')}
                        onClick={handleSelectFolder}
                        className="group w-full text-left p-4 bg-black/40 hover:bg-black/60 border border-white/5 hover:border-white/20 rounded-xl transition-all relative overflow-hidden active:scale-95 shadow-inner focus-visible:ring-2 focus-visible:ring-blue-400"
                    >
                        <div className="flex items-center gap-3 relative z-10">
                            <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
                                <FolderOpen size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-zinc-200 truncate">
                                    {destination ? destination.split('/').pop() : t('Select folder')}
                                </p>
                                <p className="text-xs text-zinc-500 truncate">
                                    {destination || t('No destination selected')}
                                </p>
                            </div>
                        </div>
                    </button>
                </section>

                {gifMode === 'optimize' && (
                    <section className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Palette size={12} /> {t('Color palette')}
                            </h3>
                            <div className="px-1 py-2">
                                <div className="flex justify-between mb-2">
                                    <span className="text-xs text-zinc-400">{t('Maximum colors')}</span>
                                    <span className="text-xs font-mono text-purple-400 bg-purple-500/10 px-1.5 rounded border border-purple-500/20">{colors}</span>
                                </div>
                                <input
                                    aria-label={t('Maximum colors')}
                                    type="range"
                                    min="2"
                                    max="256"
                                    step="1"
                                    value={colors}
                                    onChange={(e) => setColors(Number(e.target.value))}
                                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400"
                                />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Gauge size={12} /> {t('GIF compression')}
                            </h3>
                            <div className="px-1 py-2 mb-4">
                                <div className="flex justify-between mb-2">
                                    <span className="text-xs text-zinc-400">{t('Compression level')}</span>
                                    <span className="text-xs font-mono text-purple-400 bg-purple-500/10 px-1.5 rounded border border-purple-500/20">{effort}</span>
                                </div>
                                <input
                                    aria-label={t('Compression level')}
                                    type="range"
                                    min="1"
                                    max="10"
                                    step="1"
                                    value={effort}
                                    onChange={(e) => setEffort(Number(e.target.value))}
                                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-400"
                                />
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-label={t('Dithering')}
                                aria-checked={dither}
                                className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10 transition-colors mb-3"
                                onClick={() => setDither(!dither)}
                            >
                                <span className="text-sm text-zinc-300">{t('Dithering')}</span>
                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${dither ? 'bg-purple-500 border-purple-500' : 'border-zinc-600'}`}>
                                    {dither && <CheckSquare size={10} className="text-white" />}
                                </div>
                            </button>
                            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm text-zinc-300 flex items-center gap-2"><Repeat size={14} /> {t('Loop playback')}</span>
                                    <span className="text-xs text-zinc-500">{loop === 0 ? t('Infinite') : t('{{count}} times', { count: loop })}</span>
                                </div>
                                <input
                                    aria-label={t('Loop playback')}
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
                )}

                {gifMode === 'create' && (
                    <section className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2 justify-between">
                                <span className="flex items-center gap-2"><ImageIcon size={12} /> {t('Images for animation')}</span>
                                <button type="button" aria-label={t('Add images')} onClick={handleAddImages} className="text-purple-400 hover:text-purple-300 transition-colors">
                                    <Plus size={16} />
                                </button>
                            </h3>
                            {gifCreateImages.length === 0 ? (
                                <button type="button" onClick={handleAddImages} className="w-full h-32 border-2 border-dashed border-zinc-700 hover:border-zinc-500 rounded-xl flex flex-col items-center justify-center text-zinc-400 transition-colors bg-white/5 focus-visible:ring-2 focus-visible:ring-purple-400">
                                    <Plus size={24} className="mb-2 opacity-50" />
                                    <span className="text-sm">{t('Add images')}</span>
                                </button>
                            ) : (
                                <div className="space-y-2">
                                    {gifCreateImages.map((img, i) => (
                                        <div key={i} className="flex items-center gap-3 p-2 bg-white/5 rounded-lg border border-white/5">
                                            <div className="w-8 h-8 bg-zinc-800 rounded overflow-hidden">
                                            <img src={mediaUrl(img)} className="w-full h-full object-cover" alt={img.split(/[\\/]/).pop() || t('GIF frame')} />
                                            </div>
                                            <div className="flex-1 min-w-0 text-xs text-zinc-300 truncate">
                                                {img.split('/').pop()}
                                            </div>
                                            <button type="button" aria-label={t('Remove {{name}} from GIF frames', { name: img.split('/').pop() || '' })} onClick={() => setGifCreateImages(gifCreateImages.filter((_, idx) => idx !== i))} className="text-zinc-500 hover:text-red-400">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                    <button type="button" onClick={handleAddImages} className="w-full py-2 text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg hover:bg-white/5 transition-colors">
                                        + {t('Add more images')}
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Settings */}
                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">{t('Animation settings')}</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <label className="text-[10px] text-zinc-500 uppercase font-bold block mb-1">{t('Frames per second (FPS)')}</label>
                                    <input
                                        aria-label={t('Frames per second (FPS)')}
                                        type="number"
                                        value={createFps}
                                        onChange={(e) => setCreateFps(Number(e.target.value))}
                                        className="w-full bg-transparent text-sm font-mono text-white outline-none"
                                    />
                                </div>
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <label className="text-[10px] text-zinc-500 uppercase font-bold block mb-1">{t('Loop behavior')}</label>
                                    <select
                                        aria-label={t('Loop behavior')}
                                        value={createLoop}
                                        onChange={(e) => setCreateLoop(Number(e.target.value))}
                                        className="w-full bg-transparent text-sm text-white outline-none [&>option]:bg-zinc-900"
                                    >
                                        <option value={0}>{t('Infinite')}</option>
                                        <option value={1}>{t('Once')}</option>
                                        <option value={3}>{t('{{count}} times', { count: 3 })}</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                    </section>
                )}

                {gifMode === 'extract' && (
                    <section className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Film size={12} /> {t('Source GIF')}
                            </h3>
                            <button
                                type="button"
                                aria-label={t('Choose a GIF to extract frames from')}
                                onClick={handleSelectGifToExtract}
                                className="group w-full text-left p-4 bg-black/40 hover:bg-black/60 border border-white/5 hover:border-white/20 rounded-xl transition-all relative overflow-hidden active:scale-95 shadow-inner focus-visible:ring-2 focus-visible:ring-emerald-400"
                            >
                                <div className="flex items-center gap-3 relative z-10">
                                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                                        <Film size={20} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-zinc-200 truncate">
                                            {gifExtractPath ? gifExtractPath.split('/').pop() : t('Select a GIF')}
                                        </p>
                                        <p className="text-xs text-zinc-500 truncate">
                                            {gifExtractPath || t('No file selected')}
                                        </p>
                                    </div>
                                </div>
                            </button>
                        </div>

                        <div>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <Download size={12} /> {t('Frame image format')}
                            </h3>
                            <div className="flex gap-2 p-1 bg-black/40 rounded-xl border border-white/5">
                                <button
                                    onClick={() => setExtractFormat('png')}
                                    className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${extractFormat === 'png' ? 'bg-zinc-700 text-white' : 'text-zinc-500'}`}
                                >PNG</button>
                                <button
                                    onClick={() => setExtractFormat('jpg')}
                                    className={`flex-1 py-1.5 text-xs rounded-lg transition-colors ${extractFormat === 'jpg' ? 'bg-zinc-700 text-white' : 'text-zinc-500'}`}
                                >JPG</button>
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
