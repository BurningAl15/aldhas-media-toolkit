import React, { useEffect, useState } from 'react';
import { FolderOpen, Lock, FileArchive, Settings as SettingsIcon, Play, RefreshCw, AlertTriangle, Unlock, FolderLock } from 'lucide-react';
import { useSecurePackStore } from '../../store/useSecurePackStore';
import { SecurePackJob } from '../../../../shared/types';
import { translateSecurePackStage, useLocale } from '../../i18n';

export function SecurePackSidebar() {
    const { t } = useLocale();
    const {
        mode,
        job,
        outputIpzPath,
        inputIpz,
        unpackDest,
        password,
        settings,
        isProcessing,
        setMode,
        setSourceFolder,
        setOutputIpzPath,
        setInputIpz,
        setUnpackDest,
        setPassword,
        updateSettings,
        startPack,
        startUnpack
    } = useSecurePackStore();

    // Local state for toggling advanced settings
    const [showSettings, setShowSettings] = useState(false);

    // IPC Listener for progress
    useEffect(() => {
        // @ts-ignore
        const removeListener = window.electron.on('secure-pack-progress', (updatedJob: SecurePackJob) => {
            console.log('SecurePack Progress:', updatedJob);
            const currentJob = useSecurePackStore.getState().job;
            if (!currentJob || updatedJob.id === currentJob.id) {
                useSecurePackStore.getState().setJob(updatedJob);
            }
        });
        return () => { removeListener(); };
    }, []);

    const handleSelectSource = async () => {
        // @ts-ignore
        const path = await window.electron.selectFolder();
        if (path) setSourceFolder(path);
    };

    const handleSelectOutput = async () => {
        // @ts-ignore
        const folder = await window.electron.selectFolder();
        if (folder) {
            const name = job?.sourceRoot ? job.sourceRoot.split('/').pop() : 'archive';
            setOutputIpzPath(`${folder}/${name}.ipz`);
        }
    };

    // Unpack Handlers
    const handleSelectInputIpz = async () => {
        // @ts-ignore
        const path = await window.electron.invoke('dialog:openFile', { filters: [{ name: 'SecurePack', extensions: ['ipz'] }] });
        if (path) setInputIpz(path);
    };

    const handleSelectUnpackDest = async () => {
        // @ts-ignore
        const path = await window.electron.selectFolder();
        if (path) setUnpackDest(path);
    };

    const canStartPack = mode === 'pack' && job?.sourceRoot && outputIpzPath && password.length > 0 && !isProcessing;
    const canStartUnpack = mode === 'unpack' && inputIpz && unpackDest && password.length > 0 && !isProcessing;

    return (
        <div className="flex-1 flex flex-col min-h-0 bg-zinc-900/50">
            <div className="flex-1 p-6 space-y-8 overflow-y-auto custom-scrollbar">

                {/* Mode Toggle */}
                <div className="p-1 bg-black/40 rounded-xl flex gap-1 border border-white/5">
                    <button
                        onClick={() => setMode('pack')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${mode === 'pack' ? 'bg-zinc-700 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'}`}
                    >
                        <FolderLock size={14} aria-hidden="true" /> {t('Create encrypted archive')}
                    </button>
                    <button
                        onClick={() => setMode('unpack')}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${mode === 'unpack' ? 'bg-indigo-600/20 text-indigo-300 shadow-sm border border-indigo-500/20' : 'text-zinc-500 hover:text-zinc-300'}`}
                    >
                        <Unlock size={14} aria-hidden="true" /> {t('Decrypt and extract')}
                    </button>
                </div>

                {mode === 'pack' ? (
                    <>
                        {/* PACK: Source */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <FolderOpen size={12} /> {t('Source folder')}
                            </h3>
                            <button
                                type="button"
                                aria-label={t('Choose folder to archive')}
                                disabled={isProcessing}
                                onClick={!isProcessing ? handleSelectSource : undefined}
                                className={`
                                group w-full text-left p-4 bg-black/40 border border-white/5 rounded-xl transition-all relative overflow-hidden focus-visible:ring-2 focus-visible:ring-indigo-400
                                ${!isProcessing ? 'hover:bg-black/60 hover:border-white/20 active:scale-95' : 'opacity-50 cursor-not-allowed'}
                            `}
                            >
                                <div className="flex items-center gap-3 relative z-10">
                                    <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                                        <FolderOpen size={20} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-zinc-200 truncate">
                                            {job?.sourceRoot ? job.sourceRoot.split('/').pop() : t('Choose folder to archive')}
                                        </p>
                                        <p className="text-xs text-zinc-500 truncate">
                                            {job?.sourceRoot || t('Scans files in subfolders too')}
                                        </p>
                                    </div>
                                </div>
                            </button>
                        </section>
                    </>
                ) : (
                    <>
                        {/* UNPACK: Input File */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <FileArchive size={12} /> {t('Encrypted archive file')}
                            </h3>
                            <button
                                type="button"
                                aria-label={t('Choose an .ipz file')}
                                disabled={isProcessing}
                                onClick={!isProcessing ? handleSelectInputIpz : undefined}
                                className={`
                                group w-full text-left p-4 bg-black/40 border border-white/5 rounded-xl transition-all relative overflow-hidden focus-visible:ring-2 focus-visible:ring-emerald-400
                                ${!isProcessing ? 'hover:bg-black/60 hover:border-white/20 active:scale-95' : 'opacity-50 cursor-not-allowed'}
                            `}
                            >
                                <div className="flex items-center gap-3 relative z-10">
                                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                                        <Lock size={20} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-zinc-200 truncate">
                                            {inputIpz ? inputIpz.split('/').pop() : t('Choose an .ipz file')}
                                        </p>
                                        <p className="text-xs text-zinc-500 truncate">
                                            {inputIpz || t('Encrypted archive file')}
                                        </p>
                                    </div>
                                </div>
                            </button>
                        </section>
                    </>
                )}

                {/* Security (Shared) */}
                <section>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Lock size={12} /> {mode === 'pack' ? t('Encryption') : t('Decryption')}
                    </h3>
                    <div className="space-y-3">
                        <div className="p-3 bg-white/5 rounded-xl border border-white/5 focus-within:border-indigo-500/50 transition-colors">
                            <label htmlFor="secure-pack-password" className="text-xs text-zinc-300 block mb-1">{mode === 'pack' ? t('Encryption password') : t('Decryption password')}</label>
                            <input
                                id="secure-pack-password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                disabled={isProcessing}
                                placeholder={mode === 'pack' ? t('Create a strong password') : t('Enter the archive password')}
                                className="w-full bg-transparent outline-none text-white font-mono placeholder:font-sans placeholder:text-zinc-600"
                            />
                        </div>
                        <div className="px-3 py-2 bg-yellow-500/5 rounded-lg border border-yellow-500/10 flex gap-2 items-start">
                            <AlertTriangle size={14} className="text-yellow-500 mt-0.5 shrink-0" />
                            <p className="text-[10px] text-yellow-500/80 leading-snug">
                                {mode === 'pack'
                                    ? t('AES-256-GCM encryption. Files cannot be recovered without the password.')
                                    : t('Enter the same password used to create this archive.')}
                            </p>
                        </div>
                    </div>
                </section>

                {mode === 'pack' ? (
                    <>
                        {/* PACK: Output */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <FileArchive size={12} /> {t('Save encrypted archive to')}
                            </h3>
                            <button
                                type="button"
                                aria-label={t('Choose archive save location')}
                                disabled={isProcessing}
                                onClick={!isProcessing ? handleSelectOutput : undefined}
                                className={`
                                    w-full text-left p-3 bg-white/5 rounded-xl border border-white/5 flex items-center gap-3 focus-visible:ring-2 focus-visible:ring-indigo-400
                                    ${!isProcessing ? 'hover:bg-white/10' : 'opacity-50'}
                                `}
                            >
                                <div className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-zinc-400">
                                    <FileArchive size={16} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs text-zinc-400">{t('Encrypted archive file (.ipz)')}</div>
                                    <div className="text-sm text-zinc-200 truncate">
                                        {outputIpzPath ? outputIpzPath.split('/').pop() : t('Choose where to save the archive')}
                                    </div>
                                </div>
                            </button>
                        </section>

                        {/* Pack Settings */}
                        <section>
                            <button
                                type="button"
                                aria-expanded={showSettings}
                                aria-controls="secure-pack-settings"
                                onClick={() => setShowSettings(!showSettings)}
                                className="w-full flex items-center justify-between mb-3 group focus-visible:ring-2 focus-visible:ring-indigo-400"
                            >
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-2 group-hover:text-zinc-300 transition-colors">
                                    <SettingsIcon size={12} /> {t('Optimization settings')}
                                </h3>
                                <span className="text-[10px] text-zinc-600 group-hover:text-zinc-400">
                                    {showSettings ? t('Hide') : t('Show')}
                                </span>
                            </button>

                            {showSettings && (
                                <div id="secure-pack-settings" className="space-y-2 animate-in slide-in-from-top-2 fade-in duration-200">
                                    {/* Images */}
                                    <div className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                                        <span className="text-xs text-zinc-300">{t('Images')}</span>
                                        <select
                                            aria-label={t('Image compression level')}
                                            value={settings.optimization.images}
                                            onChange={(e) => updateSettings({ optimization: { ...settings.optimization, images: e.target.value as any } })}
                                            className="bg-black/40 text-xs text-white rounded px-2 py-1 border border-white/10 outline-none"
                                        >
                                            <option value="lossless">{t('Keep original quality')}</option>
                                            <option value="balanced">{t('Balanced compression')}</option>
                                            <option value="aggressive">{t('Smaller files')}</option>
                                        </select>
                                    </div>
                                    {/* Videos */}
                                    <div className="flex items-center justify-between p-2 bg-white/5 rounded-lg">
                                        <span className="text-xs text-zinc-300">{t('Videos')}</span>
                                        <select
                                            aria-label={t('Video compression level')}
                                            value={settings.optimization.videos}
                                            onChange={(e) => updateSettings({ optimization: { ...settings.optimization, videos: e.target.value as any } })}
                                            className="bg-black/40 text-xs text-white rounded px-2 py-1 border border-white/10 outline-none"
                                        >
                                            <option value="copy">{t('Keep original quality · fastest')}</option>
                                            <option value="balanced">{t('Balanced compression')}</option>
                                            <option value="small">{t('Smaller files · slower')}</option>
                                        </select>
                                    </div>
                                </div>
                            )}
                        </section>
                    </>
                ) : (
                    <>
                        {/* UNPACK: Output Dest */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                                <FolderOpen size={12} /> {t('Extract files to')}
                            </h3>
                            <button
                                type="button"
                                aria-label={t('Choose where to extract files')}
                                disabled={isProcessing}
                                onClick={!isProcessing ? handleSelectUnpackDest : undefined}
                                className={`
                                    w-full text-left p-3 bg-white/5 rounded-xl border border-white/5 flex items-center gap-3 focus-visible:ring-2 focus-visible:ring-indigo-400
                                    ${!isProcessing ? 'hover:bg-white/10' : 'opacity-50'}
                                `}
                            >
                                <div className="w-8 h-8 rounded bg-zinc-800 flex items-center justify-center text-zinc-400">
                                    <FolderOpen size={16} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="text-xs text-zinc-400">{t('Extract files to')}</div>
                                    <div className="text-sm text-zinc-200 truncate">
                                        {unpackDest ? unpackDest.split('/').pop() : t('Choose extraction folder')}
                                    </div>
                                </div>
                            </button>
                        </section>
                    </>
                )}

                {/* Progress Monitor */}
                {job && (
                    <div className="bg-zinc-800/50 rounded-xl p-4 border border-white/5 space-y-3">
                        <div className="flex justify-between items-end">
                            <div>
                                <div className="text-xs text-indigo-400 font-bold uppercase tracking-wider mb-1">{t(job.status === 'done' ? 'Completed' : job.status === 'error' ? 'Error' : 'Processing')}</div>
                                <div className="text-sm text-white font-mono">{job.progress.currentStage || job.progress.currentFile ? `...${translateSecurePackStage(job.progress.currentStage || job.progress.currentFile || '').slice(-30)}` : t('Ready')}</div>
                            </div>
                            <div className="text-2xl font-bold text-white/20">{job.progress.indeterminate ? '…' : `${job.progress.percent}%`}</div>
                        </div>
                        <div className="relative h-1.5 bg-zinc-700/50 rounded-full overflow-hidden" role="progressbar" aria-label={t('Export progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.progress.indeterminate ? undefined : job.progress.percent} aria-valuetext={job.progress.indeterminate ? t('Working…') : t('{{percent}}% complete', { percent: job.progress.percent })}>
                            {!job.progress.indeterminate && <div className={`h-full bg-indigo-500 transition-all duration-300 ${job.status === 'error' ? 'bg-red-500' : ''}`} style={{ width: `${job.progress.percent}%` }} />}
                            {job.progress.indeterminate && <>
                                {job.progress.percent > 0 && <div className="absolute inset-y-0 left-0 bg-indigo-500/50" style={{ width: `${job.progress.percent}%` }} />}
                                <div className={`progress-indeterminate absolute inset-y-0 ${job.status === 'error' ? 'bg-red-500' : 'bg-indigo-400'}`} />
                            </>}
                        </div>
                        <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
                            {mode === 'pack' && <span>{t('{{processed}} of {{total}} files', { processed: job.progress.processedFiles, total: job.progress.totalFiles })}</span>}
                            {mode === 'pack' && <span>{job.stats.finalSize > 0 ? `${(job.stats.finalSize / 1024 / 1024).toFixed(2)} MB` : ''}</span>}
                        </div>

                        {job.status === 'error' && (
                            <div className="text-xs text-red-400 bg-red-500/10 p-2 rounded border border-red-500/20">
                                {t('Error: {{message}}', { message: job.error || t('Unknown error') })}
                            </div>
                        )}
                    </div>
                )}

            </div>

            {/* Action Footer */}
            <div className="p-6 border-t border-white/5 bg-black/20 backdrop-blur-md">
                <button
                    onClick={mode === 'pack' ? startPack : startUnpack}
                    disabled={mode === 'pack' ? !canStartPack : !canStartUnpack}
                    className={`
                            w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-xl transition-all duration-300
                            ${(mode === 'pack' ? !canStartPack : !canStartUnpack)
                            ? 'bg-zinc-800/50 text-zinc-600 cursor-not-allowed border border-white/5'
                            : mode === 'pack'
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:scale-[1.02] active:scale-[0.98] text-white shadow-emerald-500/20 hover:shadow-emerald-500/40 border border-white/10'
                                : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:scale-[1.02] active:scale-[0.98] text-white shadow-indigo-500/20 hover:shadow-indigo-500/40 border border-white/10'
                        }
                        `}
                >
                    {isProcessing ? (
                        <>
                            <RefreshCw size={20} className="animate-spin" />
                            <span className="truncate max-w-[200px]">
                                {job?.progress.currentStage ? translateSecurePackStage(job.progress.currentStage) : t('Processing files…')}
                            </span>
                        </>
                    ) : mode === 'pack' ? (
                        <>
                            <Lock size={20} className={canStartPack ? 'fill-emerald-100/20' : ''} />
                            <span>{t('Create encrypted archive')}</span>
                        </>
                    ) : (
                        <>
                            <Unlock size={20} />
                            <span>{t('Decrypt and extract')}</span>
                        </>
                    )}
                </button>
            </div>
        </div >
    );
}
