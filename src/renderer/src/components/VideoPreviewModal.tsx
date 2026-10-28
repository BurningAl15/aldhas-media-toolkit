import React, { useRef, useState } from 'react';
import { Check, Loader2, Monitor, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { ImageJob } from '../../../shared/types';
import { getVideoPlatformPreset } from '../../../shared/videoPresets';
import { useBatchStore } from '../store/useBatchStore';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { mediaUrl } from '../utils/mediaUrl';
import { useLocale } from '../i18n';

interface VideoPreviewModalProps {
    job: ImageJob;
    onClose: () => void;
}

function clamp(value: number): number {
    return Math.max(0, Math.min(1, value));
}

function formatTime(seconds: number): string {
    if (!Number.isFinite(seconds)) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${minutes}:${remainder}`;
}

export function VideoPreviewModal({ job, onClose }: VideoPreviewModalProps) {
    const dialogRef = useDialogAccessibility(onClose);
    const { t } = useLocale();
    const updateJobConfig = useBatchStore(state => state.updateJobConfig);
    const videoLayout = useBatchStore(state => state.videoLayout);
    const [position, setPosition] = useState(job.localConfig?.cropPosition ?? { x: 0.5, y: 0.5 });
    const [dragging, setDragging] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [muted, setMuted] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(job.originalMetadata.duration ?? 0);
    const [previewSource, setPreviewSource] = useState(() => mediaUrl(job.sourcePath));
    const [previewReady, setPreviewReady] = useState(false);
    const [isPreparingPreview, setIsPreparingPreview] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [sourceSize, setSourceSize] = useState({
        width: job.originalMetadata.width || 16,
        height: job.originalMetadata.height || 9,
    });
    const videoRef = useRef<HTMLVideoElement>(null);
    const frameRef = useRef<HTMLDivElement>(null);
    const previewFallbackAttempted = useRef(false);
    const dragStart = useRef<{ pointerId: number; x: number; y: number; position: { x: number; y: number } } | null>(null);
    const preset = getVideoPlatformPreset(videoLayout.platformPreset);
    const isCropping = videoLayout.platformPreset !== 'original' && videoLayout.fitMode === 'crop';
    const frameAspect = preset.width && preset.height
        ? `${preset.width} / ${preset.height}`
        : `${sourceSize.width} / ${sourceSize.height}`;

    const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (!isCropping || event.button !== 0) return;
        const frame = frameRef.current;
        if (!frame) return;
        event.preventDefault();
        dragStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, position };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
    };

    const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        const start = dragStart.current;
        const frame = frameRef.current;
        if (!start || start.pointerId !== event.pointerId || !frame) return;
        const bounds = frame.getBoundingClientRect();
        const aspectRatio = sourceSize.width / Math.max(1, sourceSize.height);
        const renderedWidth = Math.max(bounds.width, bounds.height * aspectRatio);
        const renderedHeight = Math.max(bounds.height, bounds.width / aspectRatio);
        const overflowX = Math.max(0, renderedWidth - bounds.width);
        const overflowY = Math.max(0, renderedHeight - bounds.height);
        if (overflowX === 0 && overflowY === 0) return;
        setPosition({
            x: overflowX ? clamp(start.position.x - (event.clientX - start.x) / overflowX) : start.position.x,
            y: overflowY ? clamp(start.position.y - (event.clientY - start.y) / overflowY) : start.position.y,
        });
    };

    const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (dragStart.current?.pointerId === event.pointerId) {
            dragStart.current = null;
            setDragging(false);
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }
    };

    const togglePlayback = () => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play();
        else video.pause();
    };

    const handlePreviewError = () => {
        setPreviewReady(false);
        if (previewFallbackAttempted.current) {
            setIsPreparingPreview(false);
            setPreviewError('Could not play video preview.');
            return;
        }

        previewFallbackAttempted.current = true;
        setPreviewError(null);
        setIsPreparingPreview(true);
        void window.electron.prepareVideoPreview(job.sourcePath)
            .then(previewPath => setPreviewSource(mediaUrl(previewPath)))
            .catch(error => {
                console.error('Could not prepare a compatible video preview', error);
                setPreviewError('Could not prepare a compatible video preview.');
            })
            .finally(() => setIsPreparingPreview(false));
    };

    const handleSave = () => {
        updateJobConfig(job.id, { cropPosition: position });
        onClose();
    };

    return (
        <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in" role="dialog" aria-modal="true" aria-labelledby="video-preview-title">
            <div className="bg-zinc-900 border border-white/10 rounded-2xl w-[min(1050px,calc(100vw-2rem))] h-[min(720px,calc(100vh-2rem))] flex flex-col shadow-2xl overflow-hidden">
                <div className="h-14 shrink-0 border-b border-white/5 flex items-center justify-between px-6 bg-zinc-800/50">
                    <h2 id="video-preview-title" className="font-bold text-white flex items-center gap-2">
                        <Monitor size={18} className="text-blue-400" />{t('Video preview')}
                    </h2>
                    <button type="button" onClick={onClose} aria-label={t('Close video preview')} className="p-2 hover:bg-white/10 rounded-full text-zinc-400 hover:text-white transition-colors">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="flex min-h-0 flex-1 overflow-hidden">
                    <section className="flex min-w-0 flex-1 flex-col items-center justify-center gap-4 bg-black/50 p-6" aria-label={t('Video crop preview')}>
                        <div
                            ref={frameRef}
                            onPointerDown={startDrag}
                            onPointerMove={moveDrag}
                            onPointerUp={endDrag}
                            onPointerCancel={endDrag}
                            className="relative max-h-full max-w-full overflow-hidden border border-white/15 bg-black shadow-2xl"
                            style={{
                                height: 'min(460px, 62vh)',
                                aspectRatio: frameAspect,
                                cursor: isCropping ? (dragging ? 'grabbing' : 'grab') : 'default',
                                touchAction: 'none',
                            }}
                        >
                            {job.originalMetadata.thumbnailPath && !previewReady && <img
                                src={mediaUrl(job.originalMetadata.thumbnailPath)}
                                alt=""
                                aria-hidden="true"
                                className="absolute inset-0 z-0 h-full w-full"
                                style={{ objectFit: videoLayout.platformPreset === 'original' || videoLayout.fitMode === 'contain' ? 'contain' : 'cover', objectPosition: `${position.x * 100}% ${position.y * 100}%` }}
                            />}
                            <video
                                ref={videoRef}
                                src={previewSource}
                                preload="metadata"
                                muted={muted}
                                onLoadedMetadata={event => {
                                    const video = event.currentTarget;
                                    setPreviewReady(true);
                                    setPreviewError(null);
                                    setDuration(video.duration || 0);
                                    setSourceSize({ width: video.videoWidth || 16, height: video.videoHeight || 9 });
                                }}
                                onError={handlePreviewError}
                                onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
                                onPlay={() => setPlaying(true)}
                                onPause={() => setPlaying(false)}
                                onEnded={() => setPlaying(false)}
                                aria-label={t('Video crop preview')}
                                draggable={false}
                                className="relative z-10 h-full w-full select-none bg-transparent"
                                style={{
                                    objectFit: videoLayout.platformPreset === 'original' || videoLayout.fitMode === 'contain' ? 'contain' : 'cover',
                                    objectPosition: `${position.x * 100}% ${position.y * 100}%`,
                                    pointerEvents: 'none',
                                }}
                            />
                            {isPreparingPreview && <div role="status" aria-live="polite" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/75 px-6 text-center text-sm text-zinc-200">
                                <Loader2 size={24} className="animate-spin text-blue-300" aria-hidden="true" />
                                <span>{t('Preparing compatible video preview…')}</span>
                            </div>}
                            {previewError && <div role="alert" className="absolute inset-x-4 bottom-4 z-20 rounded-lg border border-amber-300/20 bg-black/85 px-3 py-2 text-center text-xs text-amber-100">
                                {t(previewError)}
                            </div>}
                            {isCropping && (
                                <div className="pointer-events-none absolute inset-0 z-10 opacity-25" aria-hidden="true" style={{
                                    backgroundImage: 'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
                                    backgroundSize: '33.3% 33.3%',
                                }} />
                            )}
                        </div>

                        <div className="w-full max-w-2xl rounded-xl border border-white/[0.08] bg-zinc-900/90 p-3">
                            <div className="flex items-center gap-3">
                                <button type="button" onClick={togglePlayback} aria-label={playing ? t('Pause preview') : t('Play preview')} className="rounded-lg p-2 text-zinc-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300">
                                    {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                                </button>
                                <span className="min-w-[82px] font-mono text-[11px] text-zinc-400">{formatTime(time)} / {formatTime(duration)}</span>
                                <input type="range" min="0" max={Math.max(0.1, duration)} step="0.1" value={Math.min(time, duration || 0)} onChange={event => {
                                    const nextTime = Number(event.target.value);
                                    if (videoRef.current) videoRef.current.currentTime = nextTime;
                                    setTime(nextTime);
                                }} aria-label={t('Video playback position')} className="min-w-0 flex-1 accent-blue-500" />
                                <button type="button" onClick={() => setMuted(value => !value)} aria-label={muted ? t('Unmute preview') : t('Mute preview')} className="rounded-lg p-2 text-zinc-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300">
                                    {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                                </button>
                            </div>
                            <p className="mt-2 text-center text-[11px] text-zinc-500">{isCropping ? t('Drag the video to adjust the crop.') : t('Choose a crop layout and Fill frame in the video controls to reposition this video.')}</p>
                        </div>
                    </section>

                    <aside className="w-80 shrink-0 overflow-y-auto border-l border-white/5 bg-zinc-900 p-6">
                        <div className="mb-5 rounded-xl border border-blue-500/20 bg-blue-500/10 p-4">
                            <h3 className="text-sm font-semibold text-blue-100">{t('Video crop position')}</h3>
                            <p className="mt-2 text-xs leading-5 text-blue-100/80">{t('The preview uses the platform layout and fit mode selected in the video controls.')}</p>
                            <p className="mt-2 text-xs text-blue-100/70">{t(preset.description)}</p>
                        </div>

                        <div className={isCropping ? 'space-y-5' : 'space-y-5 opacity-50'} aria-disabled={!isCropping}>
                            <label className="block text-xs text-zinc-400">
                                <span className="mb-2 flex justify-between"><span>{t('Horizontal crop position')}</span><span>{Math.round(position.x * 100)}%</span></span>
                                <input type="range" min="0" max="100" value={Math.round(position.x * 100)} disabled={!isCropping} onChange={event => setPosition(current => ({ ...current, x: Number(event.target.value) / 100 }))} aria-label={t('Horizontal crop position')} className="w-full accent-blue-500" />
                            </label>
                            <label className="block text-xs text-zinc-400">
                                <span className="mb-2 flex justify-between"><span>{t('Vertical crop position')}</span><span>{Math.round(position.y * 100)}%</span></span>
                                <input type="range" min="0" max="100" value={Math.round(position.y * 100)} disabled={!isCropping} onChange={event => setPosition(current => ({ ...current, y: Number(event.target.value) / 100 }))} aria-label={t('Vertical crop position')} className="w-full accent-blue-500" />
                            </label>
                            {!isCropping && <p className="text-xs leading-5 text-zinc-500">{videoLayout.platformPreset === 'original' ? t('The original layout does not crop the video.') : t('Choose Fill frame (crop edges) in the video controls to reposition the crop.')}</p>}
                        </div>
                    </aside>
                </div>

                <footer className="flex shrink-0 justify-end gap-3 border-t border-white/5 bg-black/20 p-4">
                    <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-400 hover:bg-white/5 hover:text-white">{t('Cancel')}</button>
                    <button type="button" onClick={handleSave} className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2 text-sm font-bold text-white shadow-lg shadow-blue-500/20 transition-all hover:bg-blue-500">
                        <Check size={16} aria-hidden="true" />{t('Apply crop settings')}
                    </button>
                </footer>
            </div>
        </div>
    );
}
