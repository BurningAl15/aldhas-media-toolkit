import React, { useCallback } from 'react';
import { useSecurePackStore } from '../../store/useSecurePackStore';
import { FolderLock, Image as ImageIcon, Film, ShieldCheck, HardDrive, FolderOpen } from 'lucide-react';
import { translateSecurePackStage, useLocale } from '../../i18n';

export function SecurePackMain() {
    const { t } = useLocale();
    const {
        job,
        isProcessing,
        setSourceFolder
    } = useSecurePackStore();

    const handleDrop = useCallback(async (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (isProcessing) return;

        const items = Array.from(e.dataTransfer.files);
        if (items.length > 0) {
            // We favor the first item if it is a directory, or the parent of the file
            // But strict requirement suggests "Folder". 
            // Let's try to get the path.
            // @ts-ignore
            const path = items[0].path;
            if (path) {
                // In a real app we'd check if it's a directory stat, 
                // but here we can just pass it to setSourceFolder which triggers the scan.
                // The scan logic in store/IPC should handle validation.
                setSourceFolder(path);
            }
        }
    }, [isProcessing, setSourceFolder]);

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    // Helper to format bytes
    const formatSize = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    // Render "Empty" State (No Source Selected)
    if (!job || !job.sourceRoot) {
        return (
            <div
                className="@container empty-stage relative bg-zinc-950/50 p-5"
                onDrop={handleDrop}
                onDragOver={handleDragOver}
            >
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-900/20 via-zinc-950/0 to-zinc-950/0 pointer-events-none" />

                <div className="relative z-10 text-center space-y-6 max-w-lg">
                    <div className="empty-stage-icon w-24 h-24 mx-auto bg-indigo-500/10 rounded-3xl flex items-center justify-center border border-indigo-500/20 shadow-2xl shadow-indigo-500/10 mb-8 animate-in zoom-in-50 duration-500">
                        <FolderLock size={48} className="text-indigo-400" />
                    </div>

                    <h1 className="text-2xl @lg:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-br from-white to-zinc-500 tracking-tight">
                        {t('Create encrypted archive')}
                    </h1>

                    <p className="text-zinc-400 text-base @lg:text-lg leading-relaxed">
                        {t('Drop a folder here to compress its contents and create a password-protected .ipz archive.')}
                    </p>

                    <div className="stage-extra grid grid-cols-1 @sm:grid-cols-3 gap-3 mt-8">
                        <div className="p-4 rounded-xl bg-white/5 border border-white/5 flex flex-col items-center gap-2">
                            <ShieldCheck size={20} className="text-emerald-400" />
                            <span className="text-xs font-medium text-zinc-300">AES-256</span>
                        </div>
                        <div className="p-4 rounded-xl bg-white/5 border border-white/5 flex flex-col items-center gap-2">
                            <Film size={20} className="text-blue-400" />
                            <span className="text-xs font-medium text-zinc-300">{t('Image and video compression')}</span>
                        </div>
                        <div className="p-4 rounded-xl bg-white/5 border border-white/5 flex flex-col items-center gap-2">
                            <FolderOpen size={20} className="text-amber-400" />
                            <span className="text-xs font-medium text-zinc-300">{t('Folder structure preserved')}</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // Render "Active" State (Scanning / Ready / Processing)
    return (
        <div className="@container min-h-0 flex-1 flex flex-col p-5 bg-zinc-950 overflow-y-auto">
            <div className="max-w-4xl mx-auto w-full space-y-8">

                {/* Header Info */}
                <div className="flex items-center justify-between pb-6 border-b border-white/5">
                    <div>
                        <h2 className="text-2xl font-bold text-white mb-1 flex items-center gap-3">
                            <FolderLock className="text-indigo-400" />
                            {t('Encrypted archive session')}
                        </h2>
                        <p className="text-zinc-400 text-sm font-mono flex items-center gap-2">
                            <HardDrive size={12} />
                            {job.sourceRoot}
                        </p>
                    </div>
                    <div className="text-right">
                        <div className="text-3xl font-bold text-indigo-400">{job.progress.totalFiles}</div>
                        <div className="text-xs text-zinc-400 uppercase tracking-widest">{t('Total files')}</div>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-6">
                    {/* Original Size */}
                    <div className="p-6 rounded-2xl bg-zinc-900 border border-white/5 relative group overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <HardDrive size={64} />
                        </div>
                        <div className="text-sm text-zinc-400 mb-2 uppercase tracking-wider font-semibold">{t('Total size')}</div>
                        <div className="text-3xl font-bold text-white tracking-tight">
                            {formatSize(job.stats.originalSize)}
                        </div>
                    </div>

                    {/* Content Logic (Mocked logic for now, real stats would need recursive scan breakdown) */}
                    {/* We don't have detailed breakdown in job.progress yet (only total files). 
                        Future improvement: recursive scanner returns file types map.
                        For now, we show generic intelligence. */}
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-indigo-900/20 to-zinc-900 border border-indigo-500/20 relative group overflow-hidden @2xl:col-span-2">
                        <div className="flex items-start justify-between relative z-10">
                            <div>
                                <div className="text-sm text-indigo-300 mb-2 uppercase tracking-wider font-semibold flex items-center gap-2">
                                    <ShieldCheck size={14} /> {t('Archive preparation')}
                                </div>
                                <div className="space-y-2 mt-4">
                                    <div className="flex items-center gap-3 text-zinc-300">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center text-blue-400">
                                            <ImageIcon size={16} />
                                        </div>
                                        <span className="text-sm">{t('Image compression enabled')}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-zinc-300">
                                        <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
                                            <Film size={16} />
                                        </div>
                                        <span className="text-sm">{t('Video compression enabled')}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Visual Decoration */}
                            <div className="w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl absolute -right-4 -bottom-4"></div>
                        </div>
                    </div>
                </div>

                {/* Progress Visualization (If processing) */}
                {(job.progress.percent > 0 || job.progress.indeterminate || job.status === 'done' || job.status === 'error') && (
                    <div className="space-y-3 pt-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="flex justify-between items-end">
                            <span className="text-sm font-medium text-zinc-300">{translateSecurePackStage(job.progress.currentStage)}</span>
                            <span className="text-xl font-bold text-indigo-400">{job.progress.indeterminate ? '…' : `${job.progress.percent}%`}</span>
                        </div>
                        <div className="relative h-4 bg-zinc-800 rounded-full overflow-hidden border border-white/5" role="progressbar" aria-label={t('Export progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.progress.indeterminate ? undefined : job.progress.percent} aria-valuetext={job.progress.indeterminate ? t('Working…') : t('{{percent}}% complete', { percent: job.progress.percent })}>
                            {!job.progress.indeterminate && <div className="h-full bg-gradient-to-r from-indigo-600 to-purple-500 transition-all duration-300 ease-out" style={{ width: `${job.progress.percent}%` }} />}
                            {job.progress.indeterminate && <>
                                {job.progress.percent > 0 && <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-indigo-600/60 to-purple-500/60" style={{ width: `${job.progress.percent}%` }} />}
                                <div className="progress-indeterminate absolute inset-y-0 bg-gradient-to-r from-indigo-500 to-purple-400" />
                            </>}
                        </div>
                        <div className="flex justify-between text-xs text-zinc-400 font-mono">
                            <span className="truncate max-w-[50%]">{job.progress.currentFile || '...'}</span>
                            <span>{t('{{processed}} of {{total}} files', { processed: job.progress.processedFiles, total: job.progress.totalFiles })}</span>
                        </div>
                    </div>
                )}

                {/* Empty State / Hint if Idle */}
                {job.status === 'idle' && (
                    <div className="p-8 border border-dashed border-white/10 rounded-2xl bg-white/5 text-center text-zinc-400">
                        <p>{t('Set the password and output location in the controls to create the encrypted archive.')}</p>
                    </div>
                )}
            </div>
        </div>
    );
}
