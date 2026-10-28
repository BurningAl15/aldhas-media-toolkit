import React, { useState, useEffect } from 'react';
import { Crop, FolderOpen, Settings, Zap, Volume2, Monitor, Gauge, FileVideo2, FileDown } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig, VideoOptions, VideoPlatformPreset } from '../../../../shared/types';
import { VIDEO_PLATFORM_PRESETS, getVideoPlatformPreset } from '../../../../shared/videoPresets';
import { useLocale } from '../../i18n';

interface VideoSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
    setCanExport: (canExport: boolean) => void;
}

export function VideoSidebar({ destination, setDestination, onExportReady, setCanExport }: VideoSidebarProps) {
    const { t } = useLocale();
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);
    const videoLayout = useBatchStore(state => state.videoLayout);
    const setVideoLayout = useBatchStore(state => state.setVideoLayout);

    useEffect(() => {
        setCanExport(jobs.length > 0 && !!destination);
    }, [jobs.length, destination, setCanExport]);

    // Video State
    const [format, setFormat] = useState<'mp4' | 'webm' | 'gif'>('mp4');
    const [bitrate, setBitrate] = useState('2000k'); // Default medium
    const [fps, setFps] = useState<number>(30); // Default target 30, or 0/null for auto
    const [scale, setScale] = useState<number>(1.0);
    const [removeAudio, setRemoveAudio] = useState(false);
    const { platformPreset, fitMode } = videoLayout;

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
                alert(t('Choose an output folder first.'));
                return;
            }

            const videoOptions: VideoOptions = {
                format,
                bitrate,
                fps: fps > 0 ? fps : undefined,
                scale: scale !== 1.0 ? scale : undefined,
                removeAudio,
                platformPreset,
                fitMode,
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
    }, [destination, jobs, format, bitrate, fps, scale, removeAudio, platformPreset, fitMode, t]);

    return (
        <div className="flex-1 p-6 space-y-8 overflow-y-auto">
            {/* Destination - Consistent UI */}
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
                    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex items-center gap-3 relative z-10">
                        <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:text-indigo-300 transition-colors shadow-lg shadow-indigo-900/10">
                            <FolderOpen size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-200 truncate group-hover:text-white transition-colors">
                                {destination ? destination.split('/').pop() : t('Select folder')}
                            </p>
                            <p className="text-xs text-zinc-500 truncate group-hover:text-zinc-400 transition-colors">
                                {destination || t('No destination selected')}
                            </p>
                        </div>
                    </div>
                </button>
            </section>

            {/* Config Sections */}
            <section className="space-y-6">

                {/* Social platform framing is the primary output choice. */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Crop size={13} aria-hidden="true" /> {t('Platform and aspect ratio')}
                    </h3>
                    <label htmlFor="video-platform-preset" className="mb-2 block text-xs text-zinc-400">{t('Choose a platform layout')}</label>
                    <select
                        id="video-platform-preset"
                        aria-label={t('Platform and aspect ratio')}
                        value={platformPreset}
                        onChange={event => setVideoLayout({ platformPreset: event.target.value as VideoPlatformPreset })}
                        className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-indigo-500/50"
                    >
                        {VIDEO_PLATFORM_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{t(preset.label)}</option>)}
                    </select>
                    <div className="mt-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
                        <p className="text-xs font-medium text-zinc-300">{t(getVideoPlatformPreset(platformPreset).description)}</p>
                        {platformPreset !== 'original' && <>
                            <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-black/30 p-1" role="group" aria-label={t('How should the video fit?')}>
                                <button type="button" aria-pressed={fitMode === 'crop'} onClick={() => setVideoLayout({ fitMode: 'crop' })} className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${fitMode === 'crop' ? 'bg-indigo-500/25 text-indigo-100' : 'text-zinc-500 hover:text-zinc-200'}`}>{t('Fill frame (crop edges)')}</button>
                                <button type="button" aria-pressed={fitMode === 'contain'} onClick={() => setVideoLayout({ fitMode: 'contain' })} className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${fitMode === 'contain' ? 'bg-indigo-500/25 text-indigo-100' : 'text-zinc-500 hover:text-zinc-200'}`}>{t('Fit full video (may add bars)')}</button>
                            </div>
                            <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">{fitMode === 'crop' ? t('Fills the frame and crops the edges. Check the result before exporting.') : t('Keeps the entire video and adds black bars if needed.')}</p>
                        </>}
                    </div>
                </div>

                {/* Quick Actions / Presets */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Gauge size={12} /> {t('Quick export settings')}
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
                                <div className={`font-medium ${bitrate === '5000k' && scale === 1.0 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>{t('High quality')}</div>
                                <div className="text-xs text-zinc-500">{t('Original size · 5 Mb/s · keep audio')}</div>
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
                                <Gauge size={20} />
                            </div>
                            <div>
                                <div className={`font-medium ${bitrate === '2500k' && scale === 1.0 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>{t('Balanced size and quality')}</div>
                                <div className="text-xs text-zinc-500">{t('Original size · 2.5 Mb/s · MP4')}</div>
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
                                <FileDown size={20} />
                            </div>
                            <div>
                                <div className={`font-medium ${bitrate === '1000k' && scale === 0.75 && format === 'mp4' ? 'text-white' : 'text-zinc-200'}`}>{t('Smaller file')}</div>
                                <div className="text-xs text-zinc-500">{t('75% size · 1 Mb/s · MP4')}</div>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Format Selection */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <FileVideo2 size={13} aria-hidden="true" /> {t('Export file format')}
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                        {['mp4', 'webm', 'gif'].map((fmt) => (
                            <button
                                key={fmt}
                                type="button"
                                aria-pressed={format === fmt}
                                aria-label={t('Export as {{format}}', { format: fmt.toUpperCase() })}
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
                            <Gauge size={12} /> {t('Video quality and file size')}
                        </h3>
                    </div>
                    <select
                        aria-label={t('Video quality and file size')}
                        value={bitrate}
                        onChange={(e) => setBitrate(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-indigo-500/50 appearance-none cursor-pointer"
                    >
                        <option value="5000k">{t('5 Mb/s · sharper image')}</option>
                        <option value="2500k">{t('2.5 Mb/s · balanced')}</option>
                        <option value="1000k">{t('1 Mb/s · smaller file')}</option>
                        <option value="500k">{t('0.5 Mb/s · lower quality')}</option>
                    </select>
                </div>

                {/* Advanced: FPS & Audio */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Settings size={12} /> {t('Advanced settings')}
                    </h3>

                    <div className="space-y-3">
                        {/* Audio Toggle */}
                        <button
                            type="button"
                            role="switch"
                            aria-label={t('Keep source audio')}
                            aria-checked={!removeAudio}
                            onClick={() => setRemoveAudio(!removeAudio)}
                            className="w-full text-left flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors focus-visible:ring-2 focus-visible:ring-blue-400"
                        >
                            <span className="text-sm text-zinc-300 flex items-center gap-2">
                                <Volume2 size={14} className={removeAudio ? 'text-zinc-600' : 'text-zinc-300'} />
                                {removeAudio ? t('Audio removed') : t('Keep source audio')}
                            </span>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${!removeAudio ? 'bg-indigo-500 border-indigo-500' : 'border-zinc-600'}`}>
                                {!removeAudio && <Zap size={10} className="text-white bg-transparent" />}
                            </div>
                        </button>

                        {/* Scale */}
                        <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-sm text-zinc-300 flex items-center gap-2"><Monitor size={14} aria-hidden="true" /> {t('Output resolution')}</span>
                                <span className="text-xs text-zinc-500">{scale * 100}%</span>
                            </div>
                            <input
                                aria-label={t('Output resolution')}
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
