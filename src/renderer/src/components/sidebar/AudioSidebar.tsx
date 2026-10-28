import React, { useState, useEffect } from 'react';
import { FolderOpen, Settings, Zap, Layers, Volume2, Mic } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig, AudioOptions } from '../../../../shared/types';
import { useLocale } from '../../i18n';

interface AudioSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
    setCanExport: (canExport: boolean) => void;
}

export function AudioSidebar({ destination, setDestination, onExportReady, setCanExport }: AudioSidebarProps) {
    const { t } = useLocale();
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);

    useEffect(() => {
        setCanExport(jobs.length > 0 && !!destination);
    }, [jobs.length, destination, setCanExport]);

    // Audio State
    const [format, setFormat] = useState<'mp3' | 'aac' | 'wav' | 'ogg' | 'm4a'>('mp3');
    const [bitrate, setBitrate] = useState('128k');
    const [channels, setChannels] = useState<'mono' | 'stereo'>('stereo');
    const [normalize, setNormalize] = useState(false);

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

            const audioOptions: AudioOptions = {
                format,
                bitrate,
                channels,
                normalize
            };

            const config: BatchConfig = {
                id: crypto.randomUUID(),
                destinationFolder: destination,
                targetPresets: [],
                globalOutput: {
                    format: 'auto',
                    quality: 80,
                    removeMetadata: false,
                    filenamePattern: '{name}',
                    maintainTransparency: false
                },
                audioOptions,
                strategy: 'overwrite',
                concurrency: 2 // Audio is faster, can do more
            };

            await startProcessing(config);
        });
    }, [destination, jobs, format, bitrate, channels, normalize, t]);

    return (
        <div className="flex-1 p-6 space-y-8 overflow-y-auto">
            {/* Destination */}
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

                {/* Quick Actions / Presets */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Zap size={12} /> {t('Quick audio settings')}
                    </h3>
                    <div className="grid grid-cols-1 gap-2">
                        {/* High Quality */}
                        <button
                            onClick={() => {
                                setFormat('mp3');
                                setBitrate('320k');
                                setChannels('stereo');
                                setNormalize(false);
                            }}
                            className={`
                                p-3 rounded-xl flex items-center gap-3 transition-all text-left group border
                                ${bitrate === '320k' && channels === 'stereo'
                                    ? 'bg-emerald-500/10 border-emerald-500/50 shadow-lg shadow-emerald-500/10'
                                    : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/20'}
                            `}
                        >
                            <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                                <Volume2 size={20} />
                            </div>
                            <div>
                                <div className="font-medium text-zinc-200">{t('High-fidelity music')}</div>
                                <div className="text-xs text-zinc-500">{t('MP3 · 320 kb/s · stereo')}</div>
                            </div>
                        </button>

                        {/* Podcast / Voice */}
                        <button
                            onClick={() => {
                                setFormat('mp3');
                                setBitrate('128k');
                                setChannels('mono');
                                setNormalize(true);
                            }}
                            className={`
                                p-3 rounded-xl flex items-center gap-3 transition-all text-left group border
                                ${bitrate === '128k' && channels === 'mono'
                                    ? 'bg-blue-500/10 border-blue-500/50 shadow-lg shadow-blue-500/10'
                                    : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/20'}
                            `}
                        >
                            <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
                                <Mic size={20} />
                            </div>
                            <div>
                                <div className="font-medium text-zinc-200">{t('Voice and podcast')}</div>
                                <div className="text-xs text-zinc-500">{t('MP3 · 128 kb/s · mono · even volume')}</div>
                            </div>
                        </button>
                    </div>
                </div>

                {/* Format Selection */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Layers size={12} /> {t('Audio file format')}
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                        {['mp3', 'aac', 'wav', 'ogg', 'm4a'].map((fmt) => (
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

                {/* Bitrate */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Zap size={12} /> {t('Audio quality and file size')}
                    </h3>
                    <select
                        aria-label={t('Audio quality and file size')}
                        value={bitrate}
                        onChange={(e) => setBitrate(e.target.value)}
                        className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-indigo-500/50 appearance-none cursor-pointer"
                    >
                        <option value="320k">{t('Music · highest quality')}</option>
                        <option value="256k">{t('256 kb/s · standard quality')}</option>
                        <option value="192k">{t('192 kb/s · good quality')}</option>
                        <option value="128k">{t('Voice · smaller file')}</option>
                        <option value="96k">{t('96 kb/s · low quality')}</option>
                        <option value="64k">{t('64 kb/s · very low quality')}</option>
                    </select>
                </div>

                {/* Advanced */}
                <div>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Settings size={12} /> {t('Advanced settings')}
                    </h3>
                    <div className="space-y-3">
                        {/* Channels */}
                        <div className="flex bg-white/5 p-1 rounded-lg">
                            {(['stereo', 'mono'] as const).map((ch) => (
                                <button
                                    key={ch}
                                    type="button"
                                    aria-pressed={channels === ch}
                                    onClick={() => setChannels(ch as any)}
                                    className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${channels === ch ? 'bg-indigo-500 text-white shadow' : 'text-zinc-400 hover:text-zinc-200'
                                        }`}
                                >
                                    {ch === 'stereo' ? t('Stereo') : t('Mono')}
                                </button>
                            ))}
                        </div>

                        {/* Normalize */}
                        <button
                            type="button"
                            role="switch"
                            aria-label={t('Even out volume')}
                            aria-checked={normalize}
                            onClick={() => setNormalize(!normalize)}
                            className="w-full text-left flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors focus-visible:ring-2 focus-visible:ring-blue-400"
                        >
                            <span className="text-sm text-zinc-300">{t('Even out volume')}</span>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${normalize ? 'bg-indigo-500 border-indigo-500' : 'border-zinc-600'}`}>
                                {normalize && <Zap size={10} className="text-white bg-transparent" />}
                            </div>
                        </button>
                        <p className="-mt-2 px-3 text-[10px] leading-relaxed text-zinc-500">{t('Automatically evens out changes in volume.')}</p>
                    </div>
                </div>

            </section>
        </div>
    );
}
