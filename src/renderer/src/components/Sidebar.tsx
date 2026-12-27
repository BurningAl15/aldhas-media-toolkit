import React, { useState, useRef } from 'react';
import { Zap, Loader2, Clapperboard, Film, Captions } from 'lucide-react';
import { useBatchStore } from '../store/useBatchStore';
import { ImagesSidebar } from './sidebar/ImagesSidebar';
import { GifsSidebar } from './sidebar/GifsSidebar';
import { VideoSidebar } from './sidebar/VideoSidebar';
import { AudioSidebar } from './sidebar/AudioSidebar';
import { SecurePackSidebar } from './sidebar/SecurePackSidebar';
import { VideoReviewSidebar } from './sidebar/VideoReviewSidebar';
import { Base64Sidebar } from './sidebar/Base64Sidebar';
import { useVideoReviewStore } from '../features/videoReview/store';
import { useLocale } from '../i18n';

export function Sidebar({ width }: { width: number }) {
    const { t } = useLocale();
    const allJobs = useBatchStore(state => state.jobs);
    const currentModule = useBatchStore(state => state.activeModule);
    // Export only handles the open tool, so the button counts only its files.
    const jobs = allJobs.filter(job => job.type === currentModule);
    const activeModule = useBatchStore(state => state.activeModule);
    const status = useBatchStore(state => state.status);
    const videoTool = useVideoReviewStore(state => state.tool);
    const setVideoTool = useVideoReviewStore(state => state.setTool);

    // Shared state between modules (like destination)
    const [destination, setDestination] = useState<string | null>(null);
    const [canExport, setCanExport] = useState(false);

    // We use a ref to store the current export function of the active module
    const exportRef = useRef<(() => Promise<void>) | null>(null);

    const isProcessing = status === 'processing';

    const handleExportClick = () => {
        if (exportRef.current) {
            exportRef.current();
        }
    };

    const moduleName = ({ image: t('Images'), gif: t('GIF'), video: t('Video'), audio: t('Audio'), secure: t('Encrypted archive'), base64: t('Base64') } as const)[activeModule];

    return (
            <aside style={{ '--sidebar-width': `${width}px` } as React.CSSProperties} className="app-controls" aria-label={t('Controls for {{module}}', { module: moduleName })}>
            <div className="min-h-12 shrink-0 px-5 flex items-center justify-between gap-3 border-b border-white/[0.06]">
                {activeModule !== 'video' && <span className="text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">{t('Controls for {{module}}', { module: moduleName })}</span>}
                {activeModule === 'video' && <div className="my-2 flex w-full rounded-lg border border-white/[0.08] bg-black/25 p-0.5" role="group" aria-label={t('Video tools')}>
                    <button type="button" aria-pressed={videoTool === 'convert'} onClick={() => setVideoTool('convert')} className={`video-tool-tab ${videoTool === 'convert' ? 'video-tool-tab-active' : ''}`}><Clapperboard size={14} aria-hidden="true" /><span>{t('Convert video')}</span></button>
                    <button type="button" aria-pressed={videoTool === 'review'} onClick={() => setVideoTool('review')} className={`video-tool-tab ${videoTool === 'review' ? 'video-tool-tab-active' : ''}`}><span className="inline-flex items-center" aria-hidden="true"><Film size={13} /><Captions size={13} /></span><span>{t('Frames & transcript')}</span></button>
                </div>}
            </div>

            {/* Dynamic Content based on Active Module */}
            {activeModule === 'image' && (
                <ImagesSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'gif' && (
                <GifsSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'video' && videoTool === 'convert' && (
                <VideoSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'video' && videoTool === 'review' && <VideoReviewSidebar />}

            {activeModule === 'audio' && (
                <AudioSidebar
                    destination={destination}
                    setDestination={setDestination}
                    onExportReady={(fn) => { exportRef.current = fn; }}
                    setCanExport={setCanExport}
                />
            )}

            {activeModule === 'secure' && (
                <SecurePackSidebar />
            )}

            {activeModule === 'base64' && <Base64Sidebar />}

            {/* Footer / Action (Hidden for SecurePack which has its own) */}
            {activeModule !== 'secure' && activeModule !== 'base64' && !(activeModule === 'video' && videoTool === 'review') && (
                <div className="controls-footer px-6 py-4 border-t border-white/5 bg-black/20 backdrop-blur-md">
                    <button
                        onClick={handleExportClick}
                        disabled={isProcessing || !canExport}
                        aria-describedby={!isProcessing && !canExport ? 'export-hint' : undefined}
                        aria-label={isProcessing ? t('Processing files…') : t(jobs.length === 1 ? 'Export {{count}} item' : 'Export {{count}} items', { count: jobs.length })}
                        className={`
                        w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-xl transition-all duration-300
                        ${isProcessing || !canExport
                                ? 'bg-zinc-800/50 text-zinc-500 cursor-not-allowed border border-white/5'
                                : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:scale-[1.02] active:scale-[0.98] text-white shadow-blue-500/20 hover:shadow-blue-500/40 border border-white/10'
                            }
                    `}
                    >
                        {isProcessing ? (
                            <>
                                <Loader2 size={20} className="animate-spin" />
                                <span>{t('Processing files…')}</span>
                            </>
                        ) : (
                            <>
                                <Zap size={20} className={canExport ? 'fill-yellow-300 text-yellow-100' : ''} />
                                <span>{jobs.length > 0 ? t(jobs.length === 1 ? 'Export {{count}} item' : 'Export {{count}} items', { count: jobs.length }) : t('Export')}</span>
                            </>
                        )}
                    </button>
                    {!isProcessing && !canExport && <p id="export-hint" className="mt-2.5 text-center text-xs text-zinc-400">{destination ? t('Add files to export.') : t('Choose an output folder to export.')}</p>}
                </div>
            )}
        </aside>
    );
}
