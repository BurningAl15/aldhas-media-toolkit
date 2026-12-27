import React, { useEffect, useState } from 'react';
import { Loader2, CheckCircle } from 'lucide-react';
import { useBatchStore } from '../store/useBatchStore';
import { useLocale } from '../i18n';

export function ProcessingOverlay() {
    const { t } = useLocale();
    const status = useBatchStore(state => state.status);
    const jobs = useBatchStore(state => state.jobs);
    const activeBatchJobIds = useBatchStore(state => state.activeBatchJobIds);
    const progress = useBatchStore(state => state.progress);
    const progressIndeterminate = useBatchStore(state => state.progressIndeterminate);

    const [isVisible, setIsVisible] = useState(false);

    const jobsById = new Map(jobs.map(job => [job.id, job]));
    const batchJobs = activeBatchJobIds.map(id => jobsById.get(id)).filter((job): job is NonNullable<typeof job> => Boolean(job));
    const currentJob = batchJobs.find(job => job.status === 'processing');
    const completedCount = batchJobs.filter(job => job.status === 'done' || job.status === 'error').length;
    const failedCount = batchJobs.filter(job => job.status === 'error').length;
    const totalCount = activeBatchJobIds.length;

    useEffect(() => {
        if (status === 'processing') {
            setIsVisible(true);
        } else {
            // Delay hiding for a moment to show completion
            const timer = setTimeout(() => {
                // Use a functional update or just check current prop if needed, 
                // but here we know status changed.
                setIsVisible(false);
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [status]);


    if (!isVisible || totalCount === 0) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl animate-in fade-in duration-300" role="status" aria-live="polite" aria-atomic="true">
            <div className="w-96 text-center space-y-6 p-8 rounded-3xl bg-white/5 border border-white/10 shadow-2xl">

                {/* Icon Animation */}
                <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                    <div className="absolute inset-0 bg-blue-500/20 rounded-full animate-ping duration-1000" />
                    <div className="relative z-10 w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-lg shadow-blue-500/30">
                        {completedCount === totalCount ? (
                            <CheckCircle size={40} className="text-white animate-in zoom-in duration-300" />
                        ) : (
                            <Loader2 size={40} className="text-white animate-spin" />
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <h2 className="text-xl font-bold text-white tracking-tight">
                        {completedCount === totalCount
                            ? failedCount > 0 ? t('Finished with errors') : t('All done!')
                            : t('Exporting…')}
                    </h2>
                    <p className="text-sm text-zinc-400">
                        {completedCount === totalCount
                            ? failedCount > 0
                                ? t('{{success}} succeeded, {{failed}} failed', { success: totalCount - failedCount, failed: failedCount })
                                : t('Successfully processed {{count}} files', { count: totalCount })
                            : currentJob?.progressLabel
                                ? t(currentJob.progressLabel)
                                : t('Processing file {{current}} of {{total}}', { current: Math.min(completedCount + 1, totalCount), total: totalCount })
                        }
                    </p>
                </div>

                {/* Progress Bar */}
                <div className="h-2 bg-zinc-800 rounded-full overflow-hidden relative" role="progressbar" aria-label={t('Export progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressIndeterminate ? undefined : Math.round(progress)} aria-valuetext={progressIndeterminate ? t('Working…') : t('{{percent}}% complete', { percent: Math.round(progress) })}>
                    {!progressIndeterminate && <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300 ease-out" style={{ width: `${progress}%` }} />}
                    {progressIndeterminate && <>
                        {progress > 0 && <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-500/60 to-indigo-500/60" style={{ width: `${progress}%` }} />}
                        <div className="progress-indeterminate absolute inset-y-0 bg-gradient-to-r from-blue-400 to-indigo-400" />
                    </>}
                </div>

                {/* Mini Preview or Detail (Optional) */}
                <div className="text-xs text-zinc-500 font-mono">
                    {progressIndeterminate
                        ? t('{{completed}} of {{total}} files completed · Working…', { completed: completedCount, total: totalCount })
                        : t('{{percent}}% complete', { percent: Math.round(progress) })}
                </div>
            </div>
        </div>
    );
}
