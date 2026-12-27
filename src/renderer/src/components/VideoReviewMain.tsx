import React, { useRef, useState } from 'react';
import { Clipboard, Clock3, Download, FileAudio2, FileImage, FileText, Video, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { formatTimestamp, useVideoReviewStore } from '../features/videoReview/store';
import { mediaUrl } from '../utils/mediaUrl';
import { useLocale } from '../i18n';

export function VideoReviewMain() {
    const { t } = useLocale();
    const sourcePath = useVideoReviewStore(state => state.sourcePath);
    const durationSeconds = useVideoReviewStore(state => state.durationSeconds);
    const frames = useVideoReviewStore(state => state.frames);
    const segments = useVideoReviewStore(state => state.segments);
    const error = useVideoReviewStore(state => state.error);
    const setSource = useVideoReviewStore(state => state.setSource);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [currentTime, setCurrentTime] = useState(0);

    const chooseVideo = async () => {
        const path = await window.electron.selectVideoFile();
        if (path) await setSource(path);
    };

    const saveTranscript = async (format: 'txt' | 'srt') => {
        if (!sourcePath || !segments.length) return;
        try {
            const savedPath = await window.electron.saveVideoTranscript(sourcePath, segments, format);
            if (savedPath) toast.success(t('Transcript saved'), { description: savedPath });
        } catch (saveError) {
            toast.error(t('Could not save'), { description: saveError instanceof Error ? saveError.message : t('Try again.') });
        }
    };

    const copyTranscript = async () => {
        const text = segments.map(segment => `[${formatTimestamp(segment.start)}] ${segment.text}`).join('\n');
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t('Text copied'));
        } catch { toast.error(t('Could not copy the text')); }
    };

    if (!sourcePath) {
        return (
            <section className="@container empty-stage p-4 text-center">
                <div className="review-empty-card">
                    <div className="empty-stage-icon mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/15 bg-sky-400/10 text-sky-200"><Video size={26} aria-hidden="true" /></div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-200/80">{t('Video review')}</p>
                    <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white">{t('Drop a video to get started')}</h2>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-400">{t('Extract timestamped frames and create a local transcript you can follow while watching.')}</p>
                    <button type="button" onClick={() => void chooseVideo()} className="primary-action mx-auto mt-6 w-auto px-5"><Video size={17} aria-hidden="true" />{t('Choose video')}</button>
                    <div className="stage-extra mt-8 grid w-full gap-3 text-left @lg:grid-cols-3">
                        <div className="review-step"><span>01</span><p>{t('Import a video file')}</p></div>
                        <div className="review-step"><span>02</span><p>{t('Choose an interval and extract frames')}</p></div>
                        <div className="review-step"><span>03</span><p>{t('Transcribe the audio on this device')}</p></div>
                    </div>
                    <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-400"><VolumeX size={12} aria-hidden="true" />{t('No video is uploaded to the cloud.')}</p>
                </div>
            </section>
        );
    }

    return (
        <div className="@container min-h-0 flex-1 overflow-y-auto p-5 lg:p-6">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-200/70">{t('Video review')}</p>
                    <h2 className="mt-1 truncate text-lg font-semibold text-white">{sourcePath.split(/[\\/]/).pop()}</h2>
                </div>
                <div className="flex items-center gap-3 text-xs text-zinc-400">
                    {durationSeconds > 0 && <span className="inline-flex items-center gap-1.5"><Clock3 size={14} aria-hidden="true" />{formatTimestamp(durationSeconds)}</span>}
                    <button type="button" onClick={() => void chooseVideo()} className="secondary-action w-auto px-3 py-2">{t('Change video')}</button>
                </div>
            </header>

            {error && <div role="alert" className="mb-4 rounded-lg border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

            <div className="grid min-h-0 gap-5 @4xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
                <div className="space-y-5">
                    <section className="overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                        <video
                            ref={videoRef}
                            src={mediaUrl(sourcePath)}
                            controls
                            preload="metadata"
                            onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)}
                            aria-label={t('Video player')}
                            className="max-h-[52vh] min-h-48 w-full bg-black object-contain"
                        />
                    </section>

                    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2"><FileImage size={17} className="text-sky-200" aria-hidden="true" /><h3 className="font-semibold text-zinc-100">{t('Frames')}</h3></div>
                                <p className="mt-1 text-xs text-zinc-400">{t('Frames saved with their timestamp in the video.')}</p>
                            </div>
                            {frames.length > 0 && <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-zinc-400">{t('{{count}} frames', { count: frames.length })}</span>}
                        </div>
                        {frames.length > 0 ? (
                            <div className="mt-4 grid grid-cols-2 gap-3 @xl:grid-cols-3 @6xl:grid-cols-4">
                                {frames.map(frame => (
                                    <button key={frame.path} type="button" onClick={() => { if (videoRef.current) videoRef.current.currentTime = frame.timestampSeconds; }} className="group overflow-hidden rounded-xl border border-white/10 bg-black/30 text-left hover:border-sky-300/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300" aria-label={t('Jump to {{time}}', { time: formatTimestamp(frame.timestampSeconds) })}>
                                        <img src={mediaUrl(frame.path)} alt={t('Frame at {{time}}', { time: formatTimestamp(frame.timestampSeconds) })} loading="lazy" className="aspect-video w-full object-contain transition-transform group-hover:scale-[1.02]" />
                                        <span className="block px-2.5 py-2 text-xs font-medium text-zinc-300">{formatTimestamp(frame.timestampSeconds)}</span>
                                    </button>
                                ))}
                            </div>
                        ) : <div className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-zinc-400">{t('Set the interval and choose “Extract frames”.')}</div>}
                    </section>
                </div>

                <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] p-4">
                        <div>
                            <div className="flex items-center gap-2"><FileText size={17} className="text-violet-200" aria-hidden="true" /><h3 className="font-semibold text-zinc-100">{t('Transcription')}</h3></div>
                            <p className="mt-1 text-xs text-zinc-400">{t('Select a line to jump to that moment.')}</p>
                        </div>
                        {segments.length > 0 && <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => void copyTranscript()} aria-label={t('Copy transcript')} title={t('Copy transcript')} className="icon-action"><Clipboard size={15} aria-hidden="true" /></button>
                            <button type="button" onClick={() => void saveTranscript('txt')} className="icon-action" aria-label={t('Save plain text')} title={t('Save plain text')}><Download size={15} aria-hidden="true" /><span className="ml-1 text-[11px]">TXT</span></button>
                            <button type="button" onClick={() => void saveTranscript('srt')} className="icon-action" aria-label={t('Save subtitles (SRT)')} title={t('Save subtitles (SRT)')}><Download size={15} aria-hidden="true" /><span className="ml-1 text-[11px]">SRT</span></button>
                        </div>}
                    </div>
                    {segments.length > 0 ? (
                        <div className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto" aria-label={t('Transcript lines')}>
                            {segments.map((segment, index) => {
                                const active = currentTime >= segment.start && currentTime < segment.end;
                                return <button key={`${segment.start}-${index}`} type="button" aria-label={t('Jump to transcript line at {{time}}', { time: formatTimestamp(segment.start) })} onClick={() => { if (videoRef.current) videoRef.current.currentTime = segment.start; }} className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-300 ${active ? 'bg-violet-500/10' : ''}`}>
                                    <span className="shrink-0 pt-0.5 font-mono text-[11px] text-violet-200/80">{formatTimestamp(segment.start)}</span>
                                    <span className="text-sm leading-5 text-zinc-300">{segment.text}</span>
                                </button>;
                            })}
                        </div>
                    ) : <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 text-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-400/10 text-violet-200"><FileAudio2 size={21} aria-hidden="true" /></div>
                        <p className="mt-3 text-sm font-medium text-zinc-300">{t('There is no transcript yet')}</p>
                        <p className="mt-1 max-w-xs text-xs leading-5 text-zinc-400">{t('Set up Whisper in the controls and choose “Transcribe audio”. The transcript appears here with timestamps.')}</p>
                    </div>}
                    {segments.length > 0 && <div className="border-t border-white/[0.08] px-4 py-2 text-[11px] text-zinc-400">{t('Transcript duration: {{duration}}', { duration: formatTimestamp(durationSeconds || segments.at(-1)?.end || 0) })}</div>}
                </section>
            </div>
        </div>
    );
}
