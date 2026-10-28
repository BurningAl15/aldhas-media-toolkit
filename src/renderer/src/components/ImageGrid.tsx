import React, { useState } from 'react';
import { useBatchStore } from '../store/useBatchStore';
import { X, FileImage, AlertCircle, CheckCircle, Loader2, Edit2, Plus, Music2, Video } from 'lucide-react';
import { ImageJob } from '../../../shared/types';
import { EditorModal } from './EditorModal'; // Import new modal
import { mediaUrl } from '../utils/mediaUrl';
import { translate, translateFocusMode, useLocale } from '../i18n';

function StatusBadge({ status, error }: { status: ImageJob['status'], error?: string }) {
    if (status === 'done') return <div role="status" aria-label={translate('Completed')} className="p-1 bg-green-500/20 text-green-400 rounded-full"><CheckCircle size={14} aria-hidden="true" /></div>;
    if (status === 'error') return <div role="status" aria-label={error ? translate('Error: {{message}}', { message: error }) : translate('Error')} className="p-1 bg-red-500/20 text-red-400 rounded-full" title={error}><AlertCircle size={14} aria-hidden="true" /></div>;
    if (status === 'processing') return <div role="status" aria-label={translate('Processing')} className="p-1 text-blue-400"><Loader2 size={14} className="animate-spin" aria-hidden="true" /></div>;
    return <div role="status" aria-label={translate('Waiting')} className="w-2 h-2 rounded-full bg-zinc-600" />;
}

export function ImageGrid() {
    const { t } = useLocale();
    const jobs = useBatchStore(state => state.jobs);
    const activeModule = useBatchStore(state => state.activeModule);
    const removeJob = useBatchStore(state => state.removeJob);
    const [editingJob, setEditingJob] = useState<ImageJob | null>(null);
    const [failedPreviewIds, setFailedPreviewIds] = useState<Record<string, boolean>>({});
    const addFiles = useBatchStore(state => state.addFiles);
    const typeLabel = ({ image: t('images'), gif: t('GIF images'), video: t('videos'), audio: t('audio files'), secure: t('files'), base64: t('Base64') } as const)[activeModule];

    const filteredJobs = jobs.filter(job => job.type === activeModule);

    if (filteredJobs.length === 0) {
        const handleSelectFiles = async () => {
            const paths = await window.electron.selectFiles();
            if (paths?.length) await addFiles(paths);
        };
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 border-2 border-dashed border-white/10 m-8 rounded-3xl bg-black/20 p-8 text-center">
                <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mb-6 shadow-2xl shadow-black/50">
                    <FileImage size={40} className="text-zinc-600" />
                </div>
                <h3 className="text-xl font-bold text-zinc-300 mb-2">{t('No {{type}} added', { type: typeLabel })}</h3>
                <p className="max-w-xs text-center text-base">{t('Drag {{type}} here or choose files from your device.', { type: typeLabel.toLowerCase() })}</p>
                <button type="button" onClick={handleSelectFiles} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300">
                    <Plus size={16} aria-hidden="true" /> {t('Choose files')}
                </button>
            </div>
        );
    }

    return (
        <div className="flex-1 p-8 overflow-y-auto">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4" aria-label={t('Files queued: {{count}}', { count: filteredJobs.length })}>
                {filteredJobs.map(job => (
                    <div
                        key={job.id}
                        className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-white/5 ring-1 ring-white/10 hover:ring-blue-500/50 hover:shadow-2xl hover:shadow-blue-500/10 transition-all duration-300"
                    >
                        {/* Image Preview */}
                        {job.type === 'audio' ? (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950 to-zinc-900" aria-label={t('Audio file')}>
                                <Music2 size={48} aria-hidden="true" className="text-indigo-300" />
                            </div>
                        ) : job.type === 'video' && (!job.originalMetadata.thumbnailPath || failedPreviewIds[job.id]) ? (
                            <div role="img" aria-label={t('Video thumbnail unavailable')} className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-900 to-black text-zinc-500">
                                <Video size={38} aria-hidden="true" />
                                <span className="px-3 text-center text-xs">{t('Video thumbnail unavailable')}</span>
                            </div>
                        ) : (
                            <img
                                src={mediaUrl(job.originalMetadata.thumbnailPath || job.sourcePath)}
                                alt={job.sourcePath.split('/').pop() || t('Media preview')}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                loading="lazy"
                                onError={() => setFailedPreviewIds(state => ({ ...state, [job.id]: true }))}
                            />
                        )}

                        {/* Overlay Controls */}
                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-end justify-between opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity duration-300">
                            <div className="flex flex-col min-w-0 flex-1 mr-2">
                                <span className="text-xs font-medium text-white truncate drop-shadow-md">{job.sourcePath.split('/').pop()}</span>
                                <span className="text-xs text-zinc-200 font-mono">
                                    {job.type === 'audio'
                                            ? `${job.originalMetadata.format.toUpperCase()}${job.originalMetadata.duration ? ` · ${Math.round(job.originalMetadata.duration)} ${t('sec')}` : ''}`
                                        : job.originalMetadata.width > 0
                                            ? `${job.originalMetadata.width} × ${job.originalMetadata.height}${job.originalMetadata.fps ? ` · ${job.originalMetadata.fps} fps` : ''}`
                                            : job.status === 'pending' ? t('Reading file details…') : t('Dimensions unavailable')}
                                </span>
                                {/* Show focus badge if set */}
                                {job.localConfig?.focus && job.localConfig.focus !== 'center' && (
                                    <span className="text-[9px] text-blue-300 font-bold uppercase mt-1 bg-blue-500/20 px-1.5 py-0.5 rounded w-fit border border-blue-500/30">
                                        {t('Focus')}: {translateFocusMode(job.localConfig.focus)}
                                    </span>
                                )}
                            </div>

                            <div className="flex gap-2">
                                {job.type !== 'audio' && (
                                    <button
                                        onClick={() => setEditingJob(job)}
                                        aria-label={t('Edit crop settings for {{name}}', { name: job.sourcePath.split('/').pop() || '' })}
                                        className="p-1.5 bg-white/10 hover:bg-blue-500 text-white rounded-lg backdrop-blur-md transition-colors shadow-lg"
                                        title={t('Edit crop settings')}
                                        type="button"
                                    >
                                        <Edit2 size={14} />
                                    </button>
                                )}
                                <button
                                    onClick={() => removeJob(job.id)}
                                    aria-label={t('Remove {{name}}', { name: job.sourcePath.split('/').pop() || '' })}
                                    className="p-1.5 bg-white/10 hover:bg-red-500 text-white rounded-lg backdrop-blur-md transition-colors shadow-lg"
                                    title={t('Remove file')}
                                    type="button"
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        </div>

                        {/* Status Badge */}
                        <div className="absolute top-3 right-3">
                            <StatusBadge status={job.status} error={job.error} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Render Modal if Editing */}
            {editingJob && (
                <EditorModal
                    job={editingJob}
                    onClose={() => setEditingJob(null)}
                />
            )}
        </div>
    );
}
