import React from 'react';
import { X, Monitor } from 'lucide-react';
import { ImageJob } from '../../../shared/types';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { mediaUrl } from '../utils/mediaUrl';
import { useLocale } from '../i18n';

interface VideoPreviewModalProps {
    job: ImageJob;
    onClose: () => void;
}

export function VideoPreviewModal({ job, onClose }: VideoPreviewModalProps) {
    const dialogRef = useDialogAccessibility(onClose);
    const { t } = useLocale();
    // Basic video preview UI
    return (
        <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in" role="dialog" aria-modal="true" aria-labelledby="video-preview-title">
            <div className="bg-zinc-900 border border-white/10 rounded-2xl w-[min(900px,calc(100vw-2rem))] h-[min(650px,calc(100vh-2rem))] flex flex-col shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="h-14 border-b border-white/5 flex items-center justify-between px-6 bg-zinc-800/50">
                    <h2 id="video-preview-title" className="font-bold text-white flex items-center gap-2">
                        <Monitor size={18} className="text-blue-400" />
                        {t('Video preview')}
                    </h2>
                    <button type="button" onClick={onClose} aria-label={t('Close video preview')} className="p-2 hover:bg-white/10 rounded-full text-zinc-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 flex overflow-hidden">
                    {/* Main Image Preview */}
                    <div className="flex-1 bg-black/50 p-8 flex items-center justify-center relative flex-col gap-4">

                        {/* Video Preview Container */}
                        <div
                            className="relative shadow-2xl border border-white/10 bg-zinc-800 overflow-hidden transition-all duration-500 ease-in-out flex items-center justify-center"
                            style={{
                                height: '400px',
                                width: '100%',
                                maxWidth: '100%'
                            }}
                        >
                            <img
                                src={mediaUrl(job.originalMetadata.thumbnailPath || job.sourcePath)}
                                alt={t('Video preview')}
                                className="h-full w-auto object-contain"
                            />
                        </div>
                    </div>

                    {/* Controls Sidebar - Video Specific */}
                    <div className="w-80 border-l border-white/5 bg-zinc-900 overflow-y-auto p-6 flex flex-col gap-6">
                        <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
                            <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center">
                                <Monitor size={32} className="text-zinc-600" />
                            </div>
                            <div>
                                <h3 className="font-bold text-zinc-300">{t('Video preview')}</h3>
                                <p className="text-xs text-zinc-500 mt-2 max-w-[200px] mx-auto">
                                    {t('Video cropping and trimming controls are not available yet.')}
                                </p>
                            </div>
                            <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl mt-4">
                                <p className="text-xs text-blue-200">
                                    {t('Use the quick presets in the sidebar to prepare this video.')}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-white/5 bg-black/20 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-colors">
                        {t('Close')}
                    </button>
                </div>
            </div>
        </div>
    );
}
