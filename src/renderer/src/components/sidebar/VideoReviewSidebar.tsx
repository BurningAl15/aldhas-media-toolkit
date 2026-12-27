import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileImage, FolderOpen, LoaderCircle, RefreshCw, Settings2, Video, AudioWaveform, Captions } from 'lucide-react';
import { toast } from 'sonner';
import { useVideoReviewStore } from '../../features/videoReview/store';
import { translate, translateVideoReviewMessage, useLocale } from '../../i18n';
import { WHISPER_LANGUAGES, type WhisperLanguage } from '../../../../shared/whisperLanguages';

type TranscriptionSetup = {
    ready: boolean;
    whisperPath?: string;
    modelPath?: string;
    modelSizeBytes?: number;
};

function bytesLabel(bytes?: number) {
    return bytes ? `${Math.round(bytes / (1024 * 1024))} MB` : translate('Not selected');
}

export function VideoReviewSidebar() {
    const { t, locale } = useLocale();
    const sourcePath = useVideoReviewStore(state => state.sourcePath);
    const destination = useVideoReviewStore(state => state.destination);
    const busy = useVideoReviewStore(state => state.busy);
    const setSource = useVideoReviewStore(state => state.setSource);
    const setDestination = useVideoReviewStore(state => state.setDestination);
    const setFrames = useVideoReviewStore(state => state.setFrames);
    const setSegments = useVideoReviewStore(state => state.setSegments);
    const setBusy = useVideoReviewStore(state => state.setBusy);
    const setError = useVideoReviewStore(state => state.setError);
    const [interval, setInterval] = useState(10);
    const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
    const [setup, setSetup] = useState<TranscriptionSetup | null>(null);
    const [setupBusy, setSetupBusy] = useState(false);
    const [setupProgress, setSetupProgress] = useState(0);
    const [transcriptProgress, setTranscriptProgress] = useState({ message: '', percent: 0 });
    const [autoLanguage, setAutoLanguage] = useState(true);
    const [language, setLanguage] = useState<WhisperLanguage>('es');
    const languageNames = new Intl.DisplayNames([locale], { type: 'language' });
    const languages = WHISPER_LANGUAGES.map(code => ({ code, name: languageNames.of(code) || code })).sort((a, b) => a.name.localeCompare(b.name, locale));

    const refreshSetup = useCallback(async () => setSetup(await window.electron.getVideoReviewSetup()), []);
    useEffect(() => {
        void refreshSetup();
        const onSetupChanged = () => { void refreshSetup(); };
        window.addEventListener('aldha-setup-changed', onSetupChanged);
        const unsubscribe = window.electron.onVideoReviewProgress(progress => {
            if (progress.phase === 'download-model') setSetupProgress(progress.percent);
            if (progress.phase === 'transcription') setTranscriptProgress({ message: progress.message ? translateVideoReviewMessage(progress.message) : translate('Processing…'), percent: progress.percent });
        });
        return () => { window.removeEventListener('aldha-setup-changed', onSetupChanged); unsubscribe(); };
    }, [refreshSetup]);

    const chooseVideo = async () => {
        const path = await window.electron.selectVideoFile();
        if (path) await setSource(path);
    };

    const chooseDestination = async () => {
        const path = await window.electron.selectFolder();
        if (path) setDestination(path);
    };

    const extractFrames = async () => {
        if (!sourcePath || !destination) return;
        setBusy('frames');
        setError(null);
        try {
            const result = await window.electron.extractVideoFrames(sourcePath, destination, interval, format);
            setFrames(result.frames);
            toast.success(t('Frames saved'), { description: t('{{count}} files · {{folder}}', { count: result.frames.length, folder: result.outputDir }) });
        } catch (error) {
            const message = error instanceof Error ? translateVideoReviewMessage(error.message) : t('Could not extract video frames.');
            setError(message);
            toast.error(t('Frame extraction failed'), { description: message });
        } finally {
            setBusy('idle');
        }
    };

    const transcribe = async () => {
        if (!sourcePath) return;
        setBusy('transcribing');
        setError(null);
        setTranscriptProgress({ message: t('Starting local transcription…'), percent: 0 });
        try {
            const result = await window.electron.transcribeVideo(sourcePath, autoLanguage ? 'auto' : language);
            setSegments(result.segments);
            toast.success(t('Transcript ready'), { description: t('{{count}} segments · processed on this device', { count: result.segments.length }) });
        } catch (error) {
            const message = error instanceof Error ? translateVideoReviewMessage(error.message) : t('Could not transcribe this video.');
            setError(message);
            toast.error(t('Transcription failed'), { description: message });
        } finally {
            setBusy('idle');
        }
    };

    const chooseWhisper = async () => {
        setSetupBusy(true);
        try { setSetup(await window.electron.chooseWhisperCli()); }
        catch (error) { toast.error(error instanceof Error ? translateVideoReviewMessage(error.message) : t('Could not select whisper-cli.')); }
        finally { setSetupBusy(false); }
    };

    const chooseModel = async () => {
        setSetupBusy(true);
        try { setSetup(await window.electron.chooseWhisperModel()); }
        catch (error) { toast.error(error instanceof Error ? translateVideoReviewMessage(error.message) : t('Could not select the model.')); }
        finally { setSetupBusy(false); }
    };

    const downloadModel = async () => {
        setSetupBusy(true);
        setSetupProgress(0);
        try {
            setSetup(await window.electron.downloadWhisperModel());
            toast.success(t('Local model installed'));
        } catch (error) {
            toast.error(t('Could not download the model'), { description: error instanceof Error ? translateVideoReviewMessage(error.message) : t('Try again.') });
        } finally { setSetupBusy(false); }
    };

    const busyNow = busy !== 'idle';

    return (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
            <section className="space-y-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{t('Source video')}</p>
                    <p className="mt-1 text-xs text-zinc-400">{t('The source file stays on this device.')}</p>
                </div>
                <button type="button" onClick={chooseVideo} className="control-card">
                    <Video size={19} className="shrink-0 text-sky-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-sm font-medium text-zinc-100">{sourcePath?.split(/[\\/]/).pop() || t('Choose video')}</span>
                        <span className="mt-0.5 block text-xs text-zinc-400">{sourcePath ? t('Change video') : t('Or drop it in the workspace')}</span>
                    </span>
                </button>
                {sourcePath && <button type="button" onClick={() => void setSource(null)} className="text-xs text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-300">{t('Remove video')}</button>}
            </section>

            <section className="space-y-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{t('Frames')}</p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t('Save images with timestamps to a folder.')}</p>
                </div>
                <label className="block text-xs text-zinc-400" htmlFor="frame-interval">{t('One frame every')}</label>
                <div className="flex items-center gap-2">
                    <input id="frame-interval" type="number" min={1} max={3600} value={interval} onChange={event => setInterval(Math.min(3600, Math.max(1, Number(event.target.value) || 1)))} className="control-input w-24" />
                    <span className="text-sm text-zinc-400">{t('seconds')}</span>
                    <label className="ml-auto text-xs text-zinc-400" htmlFor="frame-image-format">{t('Save as')}</label>
                    <select id="frame-image-format" aria-label={t('Image format')} value={format} onChange={event => setFormat(event.target.value as 'jpg' | 'png')} className="control-input w-24">
                        <option value="jpg">JPG</option><option value="png">PNG</option>
                    </select>
                </div>
                <button type="button" onClick={chooseDestination} className="control-card">
                    <FolderOpen size={18} className="shrink-0 text-blue-300" aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-left">
                        <span className="block text-sm font-medium">{destination ? destination.split(/[\\/]/).pop() : t('Output folder')}</span>
                        <span className="block truncate text-xs text-zinc-400">{destination || t('Choose where to save frames')}</span>
                    </span>
                </button>
                <button type="button" disabled={!sourcePath || !destination || busyNow} onClick={() => void extractFrames()} className="primary-action">
                    {busy === 'frames' ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <FileImage size={17} aria-hidden="true" />}
                    {t('Extract frames')}
                </button>
            </section>

            <section className="space-y-3 border-t border-white/10 pt-5">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">{t('Audio transcription')}</p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{t('Whisper transcribes on this device. The video is not uploaded.')}</p>
                </div>

                <div className={`rounded-xl border p-3 ${setup?.ready ? 'border-emerald-500/20 bg-emerald-500/[0.06]' : 'border-amber-500/20 bg-amber-500/[0.05]'}`}>
                    <div className="flex items-start gap-2">
                        {setupBusy ? <LoaderCircle size={16} className="mt-0.5 animate-spin text-amber-300" /> : <Settings2 size={16} className={`mt-0.5 ${setup?.ready ? 'text-emerald-300' : 'text-amber-300'}`} aria-hidden="true" />}
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{setup?.ready ? t('Local transcription is ready') : t('Set up local transcription')}</p>
                            <p className="mt-1 break-all text-[11px] leading-relaxed text-zinc-400">
                                whisper-cli: {setup?.whisperPath || t('Not found')}<br />
                                {t('Model')}: {setup?.modelPath ? `${setup.modelPath.split(/[\\/]/).pop()} · ${bytesLabel(setup.modelSizeBytes)}` : t('Not installed')}
                            </p>
                        </div>
                        <button type="button" aria-label={t('Check transcription setup again')} title={t('Check transcription setup again')} onClick={() => void refreshSetup()} className="icon-action"><RefreshCw size={14} aria-hidden="true" /></button>
                    </div>
                </div>

                {!setup?.whisperPath && <button type="button" onClick={() => void chooseWhisper()} disabled={setupBusy} className="secondary-action"><Captions size={15} aria-hidden="true" />{t('Choose whisper-cli')}</button>}
                {!setup?.modelPath && (
                    <div className="space-y-2">
                        <button type="button" onClick={() => void chooseModel()} disabled={setupBusy} className="secondary-action"><FolderOpen size={15} aria-hidden="true" />{t('I already have a model file (.bin)')}</button>
                        <button type="button" onClick={() => void downloadModel()} disabled={setupBusy} className="secondary-action border-sky-500/20 text-sky-200 hover:bg-sky-500/10">
                            {setupBusy ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}
                            {t('Download local model · about 466 MB')}
                        </button>
                        {setupBusy && setupProgress > 0 && <div className="space-y-1" role="status" aria-live="polite"><div className="flex justify-between text-[11px] text-zinc-400"><span>{t('Downloading model')}</span><span>{setupProgress}%</span></div><div className="h-1.5 overflow-hidden rounded bg-zinc-800"><div className="h-full bg-sky-400 transition-[width]" style={{ width: `${setupProgress}%` }} /></div></div>}
                    </div>
                )}

                <div className="space-y-3 rounded-xl border border-white/10 p-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
                        <input type="checkbox" checked={autoLanguage} disabled={busyNow} onChange={event => setAutoLanguage(event.target.checked)} />
                        {t('Detect spoken language automatically')}
                    </label>
                    <label htmlFor="transcription-language" className="block text-xs text-zinc-400">{t('Spoken language')}</label>
                    <select id="transcription-language" value={language} disabled={autoLanguage || busyNow} onChange={event => setLanguage(event.target.value as WhisperLanguage)} className="control-input w-full disabled:opacity-50">
                        {languages.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
                    </select>
                    <p className="text-xs leading-relaxed text-zinc-400">{t('Choose the language spoken in the audio if automatic detection is incorrect.')}</p>
                </div>

                <button type="button" disabled={!sourcePath || !setup?.ready || busyNow} onClick={() => void transcribe()} className="primary-action bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:from-zinc-800 disabled:to-zinc-800">
                    {busy === 'transcribing' ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <AudioWaveform size={17} aria-hidden="true" />}
                    {busy === 'transcribing' ? t('Transcribing on this device…') : t('Transcribe audio')}
                </button>
                {busy === 'transcribing' && <div className="space-y-1" role="status" aria-live="polite"><div className="flex justify-between text-[11px] text-zinc-400"><span>{transcriptProgress.message}</span><span>{transcriptProgress.percent}%</span></div><div className="h-1.5 overflow-hidden rounded bg-zinc-800"><div className="h-full bg-violet-400 transition-[width]" style={{ width: `${transcriptProgress.percent}%` }} /></div></div>}
            </section>

            {busy === 'loading' && <p className="text-xs text-zinc-400">{t('Reading video details…')}</p>}
        </div>
    );
}
