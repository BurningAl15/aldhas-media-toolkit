import React, { useState } from 'react';
import { useBatchStore } from '../store/useBatchStore';
import { X, FileImage, AlertCircle, CheckCircle, Loader2, Edit2 } from 'lucide-react'; // Added Edit2
import { ImageJob } from '../../../shared/types';
import { EditorModal } from './EditorModal'; // Import new modal

function StatusBadge({ status, error }: { status: ImageJob['status'], error?: string }) {
    if (status === 'done') return <div className="p-1 bg-green-500/20 text-green-400 rounded-full"><CheckCircle size={14} /></div>;
    if (status === 'error') return <div className="p-1 bg-red-500/20 text-red-400 rounded-full" title={error}><AlertCircle size={14} /></div>;
    if (status === 'processing') return <div className="p-1 text-blue-400"><Loader2 size={14} className="animate-spin" /></div>;
    return <div className="w-2 h-2 rounded-full bg-zinc-600" />;
}

export function ImageGrid() {
    const jobs = useBatchStore(state => state.jobs);
    const activeModule = useBatchStore(state => state.activeModule);
    const removeJob = useBatchStore(state => state.removeJob);
    const [editingJob, setEditingJob] = useState<ImageJob | null>(null);

    const filteredJobs = jobs.filter(job => job.type === activeModule);

    if (filteredJobs.length === 0) {
        const typeLabel = activeModule === 'video' ? 'Videos' : activeModule === 'gif' ? 'GIFs' : 'Images';
        return (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 border-2 border-dashed border-white/5 m-8 rounded-3xl bg-black/20">
                <div className="w-20 h-20 rounded-2xl bg-white/5 flex items-center justify-center mb-6 shadow-2xl shadow-black/50">
                    <FileImage size={40} className="text-zinc-600" />
                </div>
                <h3 className="text-xl font-bold text-zinc-300 mb-2">No {typeLabel} Added</h3>
                <p className="max-w-xs text-center text-sm">Drag and drop files here or select a folder to start processing.</p>
            </div>
        );
    }

    return (
        <div className="flex-1 p-8 overflow-y-auto">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {filteredJobs.map(job => (
                    <div
                        key={job.id}
                        className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-white/5 ring-1 ring-white/10 hover:ring-blue-500/50 hover:shadow-2xl hover:shadow-blue-500/10 transition-all duration-300"
                    >
                        {/* Image Preview */}
                        <img
                            src={job.originalMetadata.thumbnailPath ? `media://${job.originalMetadata.thumbnailPath}` : `media://${job.sourcePath}`}
                            alt="preview"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                        />

                        {/* Overlay Controls */}
                        <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-end justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <div className="flex flex-col min-w-0 flex-1 mr-2">
                                <span className="text-xs font-medium text-white truncate drop-shadow-md">{job.sourcePath.split('/').pop()}</span>
                                <span className="text-[10px] text-zinc-300 font-mono">
                                    {job.originalMetadata.width > 0 ? `${job.originalMetadata.width}x${job.originalMetadata.height}` : 'Scanning...'}
                                </span>
                                {/* Show focus badge if set */}
                                {job.localConfig?.focus && job.localConfig.focus !== 'center' && (
                                    <span className="text-[9px] text-blue-300 font-bold uppercase mt-1 bg-blue-500/20 px-1.5 py-0.5 rounded w-fit border border-blue-500/30">
                                        Focus: {job.localConfig.focus.replace('-', ' ')}
                                    </span>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <button
                                    onClick={() => setEditingJob(job)}
                                    className="p-1.5 bg-white/10 hover:bg-blue-500 text-white rounded-lg backdrop-blur-md transition-colors shadow-lg"
                                    title="Edit Focus"
                                >
                                    <Edit2 size={14} />
                                </button>
                                <button
                                    onClick={() => removeJob(job.id)}
                                    className="p-1.5 bg-white/10 hover:bg-red-500 text-white rounded-lg backdrop-blur-md transition-colors shadow-lg"
                                    title="Remove"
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
