import React, { useEffect, useRef, useState } from 'react';
import { FileUp, Loader2, Settings2, Video } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ImageGrid } from './ImageGrid';
import { useBatchStore } from '../store/useBatchStore';
import { SecurePackMain } from './securePack/SecurePackMain';
import { useSecurePackStore } from '../store/useSecurePackStore';
import { ModuleSelector } from './sidebar/ModuleSelector';
import { VideoReviewMain } from './VideoReviewMain';
import { useVideoReviewStore } from '../features/videoReview/store';
import { Base64Main } from './Base64Main';
import { useBase64Store } from '../features/base64/store';
import { useLocale } from '../i18n';

const MIN_SIDEBAR_WIDTH = 260;
const MAX_SIDEBAR_WIDTH = 520;

export function Layout({ onOpenSetup }: { onOpenSetup: () => void }) {
    const { locale, setLocale, t } = useLocale();
    const addFiles = useBatchStore(state => state.addFiles);
    const jobs = useBatchStore(state => state.jobs);
    const progress = useBatchStore(state => state.progress);
    const progressIndeterminate = useBatchStore(state => state.progressIndeterminate);
    const batchStatus = useBatchStore(state => state.status);
    const activeModule = useBatchStore(state => state.activeModule);
    const { setSourceFolder, setInputIpz, setMode } = useSecurePackStore();
    const videoTool = useVideoReviewStore(state => state.tool);
    const setVideoSource = useVideoReviewStore(state => state.setSource);
    const videoBusy = useVideoReviewStore(state => state.busy);
    const base64Busy = useBase64Store(state => state.busy);
    const base64ItemsCount = useBase64Store(state => state.items.length);
    const [isDragging, setIsDragging] = useState(false);
    const [sidebarWidth, setSidebarWidth] = useState(() => {
        const stored = Number(localStorage.getItem('imageprep-sidebar-width'));
        return Number.isFinite(stored) && stored >= MIN_SIDEBAR_WIDTH && stored <= MAX_SIDEBAR_WIDTH ? stored : 336;
    });
    const sidebarWidthRef = useRef(sidebarWidth);
    const resizeStart = useRef<{ x: number; width: number } | null>(null);

    useEffect(() => {
        document.documentElement.lang = locale;
    }, [locale]);

    useEffect(() => {
        const handleResizeMove = (event: PointerEvent) => {
            const start = resizeStart.current;
            if (!start) return;
            const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, start.width + event.clientX - start.x));
            sidebarWidthRef.current = next;
            setSidebarWidth(next);
        };
        const handleResizeEnd = () => {
            if (!resizeStart.current) return;
            resizeStart.current = null;
            localStorage.setItem('imageprep-sidebar-width', String(sidebarWidthRef.current));
        };
        const handleMouseMove = (event: MouseEvent) => handleResizeMove(event as unknown as PointerEvent);
        window.addEventListener('pointermove', handleResizeMove);
        window.addEventListener('pointerup', handleResizeEnd);
        window.addEventListener('pointercancel', handleResizeEnd);
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleResizeEnd);
        return () => {
            window.removeEventListener('pointermove', handleResizeMove);
            window.removeEventListener('pointerup', handleResizeEnd);
            window.removeEventListener('pointercancel', handleResizeEnd);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleResizeEnd);
        };
    }, []);

    const saveSidebarWidth = (width: number) => {
        const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, width));
        sidebarWidthRef.current = next;
        setSidebarWidth(next);
        localStorage.setItem('imageprep-sidebar-width', String(next));
    };

    const handleDragOver = (event: React.DragEvent) => {
        if (!Array.from(event.dataTransfer.types).includes('Files')) return;
        event.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (event: React.DragEvent) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setIsDragging(false);
    };

    const handleDrop = async (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        if (activeModule === 'base64') {
            await useBase64Store.getState().addTextFiles(Array.from(event.dataTransfer.files));
            return;
        }
        const paths: string[] = [];
        for (const file of Array.from(event.dataTransfer.files)) {
            try {
                const filePath = await window.electron.getPathForFile(file);
                if (filePath) paths.push(filePath);
            } catch (error) {
                console.error('Failed to get path for dropped file', file.name, error);
            }
        }
        if (!paths.length) return;

        if (activeModule === 'video' && videoTool === 'review') {
            const video = paths.find(filePath => /\.(mp4|webm|mov|mkv|m4v)$/i.test(filePath));
            if (video) await setVideoSource(video);
            else window.alert(t('Drop a supported video file (MP4, MOV, WebM, or MKV).'));
            return;
        }

        if (activeModule === 'secure') {
            const sourcePath = paths[0];
            if (sourcePath.toLowerCase().endsWith('.ipz')) {
                setMode('unpack');
                setInputIpz(sourcePath);
            } else {
                setMode('pack');
                setSourceFolder(sourcePath);
            }
        } else if (activeModule === 'gif') {
            const gifMode = useBatchStore.getState().gifMode;
            const addGifCreateImages = useBatchStore.getState().addGifCreateImages;
            const setGifExtractPath = useBatchStore.getState().setGifExtractPath;
            if (gifMode === 'create') {
                addGifCreateImages(paths.filter(filePath => ['.jpg', '.jpeg', '.png', '.webp'].includes(filePath.toLowerCase().slice(filePath.lastIndexOf('.')))));
            } else if (gifMode === 'extract') {
                const gif = paths.find(filePath => filePath.toLowerCase().endsWith('.gif'));
                if (gif) setGifExtractPath(gif);
            } else await addFiles(paths);
        } else await addFiles(paths);
    };

    const activeJobs = jobs.filter(job => job.type === activeModule);
    const moduleTitle = ({ image: t('Image preparation'), gif: t('GIF tools'), video: videoTool === 'review' ? t('Frames & transcript') : t('Video conversion'), audio: t('Audio conversion'), secure: t('Encrypted archive workspace'), base64: t('Base64 media') } as const)[activeModule];
    const isWorking = activeModule === 'base64'
        ? base64Busy !== 'idle'
        : activeModule === 'video' && videoTool === 'review'
            ? videoBusy !== 'idle'
            : batchStatus === 'processing';

    return (
        <div className="flex h-screen w-screen flex-col overflow-hidden text-zinc-100 relative" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            {isDragging && <div className="drop-overlay" aria-hidden="true"><div className="drop-overlay-card"><span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/10 text-sky-200">{activeModule === 'video' && videoTool === 'review' ? <Video size={23} /> : <FileUp size={23} />}</span><h2>{activeModule === 'video' && videoTool === 'review' ? t('Drop video to review it') : activeModule === 'base64' ? t('Drop .txt files with Base64 content here.') : t('Drop files here')}</h2><p>{activeModule === 'video' && videoTool === 'review' ? t('Choose frames and transcribe audio from the Frames & transcript tab.') : activeModule === 'base64' ? t('One Base64 value per line. Data URLs are supported.') : t('Aldha\'s Media Toolkit will add them to the current workspace.')}</p></div></div>}

            <header className="app-titlebar">
                <div className="titlebar-brand" style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
                    <span className="brand-mark"><img src="./aldha-portrait-logo.png" alt="" /></span>
                    <h1 aria-label="Aldha's Media Toolkit">Aldha's Toolkit</h1>
                </div>
                <ModuleSelector />
                <button type="button" onClick={onOpenSetup} aria-label={locale === 'es' ? 'Preparación y requisitos' : 'Setup and requirements'} title={locale === 'es' ? 'Preparación y requisitos' : 'Setup and requirements'} className="icon-action shrink-0"><Settings2 size={17} aria-hidden="true" /></button>
                <label className="locale-picker">
                    <span className="sr-only">{t('Language')}</span>
                    <select aria-label={t('Language')} value={locale} onChange={event => setLocale(event.target.value as 'en' | 'es')}>
                        <option value="es">Español</option>
                        <option value="en">English</option>
                    </select>
                </label>
                <div className="titlebar-status" aria-live="polite">
                    {isWorking ? <Loader2 size={14} className="animate-spin text-sky-300" aria-hidden="true" /> : <span className="status-dot" />}
                    <span>{isWorking ? t('Working').toLocaleUpperCase(locale) : t('Ready').toLocaleUpperCase(locale)}</span>
                </div>
            </header>

            <div className="flex min-h-0 flex-1">
                <Sidebar width={sidebarWidth} />
                <div
                    className="sidebar-resizer"
                    role="separator"
                    aria-label={t('Drag to change the control panel width')}
                    title={t('Drag to change the control panel width')}
                    aria-orientation="vertical"
                    aria-valuemin={MIN_SIDEBAR_WIDTH}
                    aria-valuemax={MAX_SIDEBAR_WIDTH}
                    aria-valuenow={sidebarWidth}
                    tabIndex={0}
                    onDoubleClick={() => saveSidebarWidth(336)}
                    onPointerDown={event => {
                        event.preventDefault();
                        resizeStart.current = { x: event.clientX, width: sidebarWidth };
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onMouseDown={event => {
                        event.preventDefault();
                        resizeStart.current = { x: event.clientX, width: sidebarWidthRef.current };
                    }}
                    onKeyDown={event => {
                        const step = event.shiftKey ? 48 : 16;
                        if (event.key === 'ArrowLeft') { event.preventDefault(); saveSidebarWidth(sidebarWidth - step); }
                        else if (event.key === 'ArrowRight') { event.preventDefault(); saveSidebarWidth(sidebarWidth + step); }
                        else if (event.key === 'Home') { event.preventDefault(); saveSidebarWidth(MIN_SIDEBAR_WIDTH); }
                        else if (event.key === 'End') { event.preventDefault(); saveSidebarWidth(MAX_SIDEBAR_WIDTH); }
                    }}
                />
                <main id="module-panel" role="tabpanel" aria-labelledby={`module-tab-${activeModule}`} className="flex min-w-0 flex-1 flex-col relative">
                    <div className="workspace-heading">
                        <div className="min-w-0">
                            <h2 className="truncate">{moduleTitle}</h2>
                            <p>{activeModule === 'video' && videoTool === 'review' ? t('Frames and transcript are processed locally.') : activeModule === 'base64' ? t(base64ItemsCount === 1 ? '{{count}} item in this workspace' : '{{count}} items in this workspace', { count: base64ItemsCount }) : t(activeJobs.length === 1 ? '{{count}} item in this workspace' : '{{count}} items in this workspace', { count: activeJobs.length })}</p>
                        </div>
                        {activeModule === 'video' && videoTool === 'review' && <span className="privacy-label">{t('Processing locally').toLocaleUpperCase(locale)}</span>}
                        {activeModule === 'base64' && <span className="privacy-label">{t('Decoded content stays on this device.').toLocaleUpperCase(locale)}</span>}
                    </div>

                    {activeModule === 'secure' ? <SecurePackMain />
                        : activeModule === 'video' && videoTool === 'review' ? <VideoReviewMain />
                            : activeModule === 'base64' ? <Base64Main />
                                : <ImageGrid />}

                    {!(activeModule === 'video' && videoTool === 'review') && activeModule !== 'base64' && <div className="relative h-1 w-full overflow-hidden bg-zinc-900" role="progressbar" aria-label={t('Export progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={batchStatus === 'processing' && progressIndeterminate ? undefined : progress} aria-valuetext={progressIndeterminate ? t('Working…') : t('{{percent}}% complete', { percent: progress })}>
                        {!progressIndeterminate && <div className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-300" style={{ width: `${progress}%` }} />}
                        {progressIndeterminate && <>
                            {progress > 0 && <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500/60 to-indigo-500/60" style={{ width: `${progress}%` }} />}
                            <div className="progress-indeterminate absolute inset-y-0 bg-gradient-to-r from-sky-400 to-indigo-400" />
                        </>}
                    </div>}
                </main>
            </div>
        </div>
    );
}
