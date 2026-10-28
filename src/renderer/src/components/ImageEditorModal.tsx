import React, { useRef, useState } from 'react';
import { X, Check, Grid3X3, Crosshair, Monitor, Zap, ArrowUpLeft, ArrowUp, ArrowUpRight, ArrowLeft, ArrowRight, ArrowDownLeft, ArrowDown, ArrowDownRight } from 'lucide-react';
import { ImageJob, FocusMode } from '../../../shared/types';
import { PRESETS } from '../../../shared/presets';
import { useBatchStore } from '../store/useBatchStore';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { mediaUrl } from '../utils/mediaUrl';
import { translateFocusMode, useLocale } from '../i18n';

interface ImageEditorModalProps {
    job: ImageJob;
    onClose: () => void;
}

const FOCUS_OPTIONS: { id: FocusMode; label: string; icon?: React.ReactNode }[] = [
    { id: 'top-left', label: 'Top left', icon: <ArrowUpLeft size={16} /> },
    { id: 'top', label: 'Top center', icon: <ArrowUp size={16} /> },
    { id: 'top-right', label: 'Top right', icon: <ArrowUpRight size={16} /> },
    { id: 'left', label: 'Center left', icon: <ArrowLeft size={16} /> },
    { id: 'center', label: 'Center', icon: <Crosshair size={16} /> },
    { id: 'right', label: 'Center right', icon: <ArrowRight size={16} /> },
    { id: 'bottom-left', label: 'Bottom left', icon: <ArrowDownLeft size={16} /> },
    { id: 'bottom', label: 'Bottom center', icon: <ArrowDown size={16} /> },
    { id: 'bottom-right', label: 'Bottom right', icon: <ArrowDownRight size={16} /> },
];

export function ImageEditorModal({ job, onClose }: ImageEditorModalProps) {
    const { t } = useLocale();
    const dialogRef = useDialogAccessibility(onClose);
    const updateJobConfig = useBatchStore(state => state.updateJobConfig);
    const [focus, setFocus] = useState<FocusMode>(job.localConfig?.focus || 'center');
    const [fit, setFit] = useState<'cover' | 'contain' | 'contain-blur'>(job.localConfig?.fit || 'cover');
    const [customPosition, setCustomPosition] = useState(job.localConfig?.cropPosition || null);
    const [dragging, setDragging] = useState(false);
    const previewRef = useRef<HTMLDivElement>(null);
    const dragStart = useRef<{ pointerId: number; x: number; y: number; position: { x: number; y: number } } | null>(null);
    const [previewPresetId, setPreviewPresetId] = useState<string>('ig_story');

    const handleSave = () => {
        updateJobConfig(job.id, { focus, fit, cropPosition: customPosition || undefined });
        onClose();
    };

    const getPositionForFocus = (mode: FocusMode) => {
        switch (mode) {
            case 'top-left': return { x: 0, y: 0 };
            case 'top': return { x: 0.5, y: 0 };
            case 'top-right': return { x: 1, y: 0 };
            case 'left': return { x: 0, y: 0.5 };
            case 'right': return { x: 1, y: 0.5 };
            case 'bottom-left': return { x: 0, y: 1 };
            case 'bottom': return { x: 0.5, y: 1 };
            case 'bottom-right': return { x: 1, y: 1 };
            default: return { x: 0.5, y: 0.5 };
        }
    };

    const position = customPosition || getPositionForFocus(focus);
    const setPosition = (next: { x: number; y: number }) => {
        setFocus('center');
        setCustomPosition({ x: Math.max(0, Math.min(1, next.x)), y: Math.max(0, Math.min(1, next.y)) });
    };
    const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (fit !== 'cover' || event.button !== 0) return;
        const frame = previewRef.current;
        if (!frame) return;
        event.preventDefault();
        dragStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, position };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
    };
    const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        const start = dragStart.current;
        const frame = previewRef.current;
        const image = frame?.querySelector('img[data-crop-image]');
        if (!start || start.pointerId !== event.pointerId || !frame || !(image instanceof HTMLImageElement)) return;
        const bounds = frame.getBoundingClientRect();
        const aspectRatio = image.naturalWidth / Math.max(1, image.naturalHeight);
        const renderedWidth = Math.max(bounds.width, bounds.height * aspectRatio);
        const renderedHeight = Math.max(bounds.height, bounds.width / aspectRatio);
        const overflowX = Math.max(0, renderedWidth - bounds.width);
        const overflowY = Math.max(0, renderedHeight - bounds.height);
        if (overflowX === 0 && overflowY === 0) return;
        setPosition({
            x: overflowX ? start.position.x - (event.clientX - start.x) / overflowX : start.position.x,
            y: overflowY ? start.position.y - (event.clientY - start.y) / overflowY : start.position.y,
        });
    };
    const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
        if (dragStart.current?.pointerId === event.pointerId) {
            dragStart.current = null;
            setDragging(false);
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        }
    };
    const changeFocus = (nextFocus: FocusMode) => {
        setFocus(nextFocus);
        setCustomPosition(null);
    };

    const activePreset = PRESETS[previewPresetId];
    const aspectRatio = (activePreset?.width && activePreset?.height) ? activePreset.width / activePreset.height : 1;

    return (
        <div ref={dialogRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in" role="dialog" aria-modal="true" aria-labelledby="image-editor-title">
            <div className="bg-zinc-900 border border-white/10 rounded-2xl w-[min(900px,calc(100vw-2rem))] h-[min(650px,calc(100vh-2rem))] flex flex-col shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="h-14 border-b border-white/5 flex items-center justify-between px-6 bg-zinc-800/50">
                    <h2 id="image-editor-title" className="font-bold text-white flex items-center gap-2">
                        <Grid3X3 size={18} className="text-blue-400" />
                        {t('Adjust image crop')}
                    </h2>
                    <button type="button" onClick={onClose} aria-label={t('Close image editor')} className="p-2 hover:bg-white/10 rounded-full text-zinc-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 flex overflow-hidden">
                    {/* Main Image Preview */}
                    <div className="flex-1 bg-black/50 p-8 flex items-center justify-center relative flex-col gap-4">

                        {/* Preview Controls */}
                        <div className="flex items-center gap-3 bg-zinc-900/80 p-2 rounded-lg border border-white/10">
                            <span className="text-xs text-zinc-400 font-medium pl-2">{t('Preview crop for')}</span>
                            <select
                                aria-label={t('Preview crop preset')}
                                value={previewPresetId}
                                onChange={(e) => setPreviewPresetId(e.target.value)}
                                className="bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500/50"
                            >
                                <option value="ig_post">{t('Square post')}</option>
                                <option value="ig_story">{t('Vertical story')}</option>
                                <option value="web_hero">{t('Landscape hero image')}</option>
                                <option value="ios_screenshot">{t('Tall iPhone screenshot')}</option>
                            </select>
                            {['entropy', 'attention'].includes(focus) && (
                                <span className="text-[10px] text-yellow-500/80 flex items-center gap-1 bg-yellow-500/10 px-2 py-0.5 rounded">
                                    <Zap size={10} /> {t('Smart focus is shown at the center in this preview.')}
                                </span>
                            )}
                        </div>

                        {/* Crop Simulator Container */}
                        <div
                            ref={previewRef}
                            onPointerDown={startDrag}
                            onPointerMove={moveDrag}
                            onPointerUp={endDrag}
                            onPointerCancel={endDrag}
                            className="relative shadow-2xl border border-white/10 bg-zinc-800 overflow-hidden transition-all duration-500 ease-in-out"
                            style={{
                                height: '400px',
                                aspectRatio: aspectRatio,
                                maxWidth: '100%',
                                cursor: fit === 'cover' ? (dragging ? 'grabbing' : 'grab') : 'default',
                                touchAction: 'none'
                            }}
                        >
                            {/* BLUR BACKGROUND LAYER (Visible only in contain-blur mode) */}
                            {fit === 'contain-blur' && (
                                <img
                                    src={mediaUrl(job.sourcePath)}
                                    alt=""
                                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-70"
                                    style={{ objectPosition: `${position.x * 100}% ${position.y * 100}%` }}
                                />
                            )}

                            {/* MAIN IMAGE */}
                            <img
                                src={mediaUrl(job.sourcePath)}
                                data-crop-image
                                alt={t('Crop preview of {{name}}', { name: job.sourcePath.split(/[\\/]/).pop() || job.sourcePath })}
                                draggable={false}
                                className="relative h-full w-auto mx-auto transition-all duration-150 z-10 block pointer-events-none select-none"
                                style={{
                                    width: '100%',
                                    objectFit: fit === 'contain-blur' ? 'contain' : 'cover',
                                    objectPosition: fit === 'contain-blur' ? 'center' : `${position.x * 100}% ${position.y * 100}%`
                                }}
                            />

                            {fit === 'cover' && <div className="pointer-events-none absolute bottom-2 left-1/2 z-30 -translate-x-1/2 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[10px] text-white/80">{t('Drag the image to adjust the crop.')}</div>}

                            {/* Grid Overlay */}
                            <div className="absolute inset-0 pointer-events-none opacity-20 z-20"
                                style={{
                                    backgroundImage: 'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
                                    backgroundSize: '33.3% 33.3%'
                                }}
                            />
                        </div>
                    </div>

                    {/* Controls Sidebar */}
                    <div className="w-80 border-l border-white/5 bg-zinc-900 overflow-y-auto p-6 flex flex-col gap-6">

                        {/* Instructions */}
                        <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                            <p className="text-xs text-blue-200">
                                {t('Choose which part of the image to keep visible after cropping.')}
                            </p>
                        </div>

                        {/* Fit Mode Toggle */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">{t('How the image fits')}</h3>
                            <div className="flex bg-black/40 p-1 rounded-lg border border-white/5">
                                <button
                                    type="button"
                                    aria-pressed={fit === 'cover'}
                                    onClick={() => setFit('cover')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-all ${fit === 'cover' ? 'bg-zinc-700 text-white shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                                >
                                    {t('Crop to fill')}
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={fit === 'contain-blur'}
                                    onClick={() => setFit('contain-blur')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-all ${fit === 'contain-blur' ? 'bg-blue-600 text-white shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                                >
                                    {t('Fill with blurred background')}
                                </button>
                            </div>
                            <p className="text-[10px] text-zinc-500 mt-2 px-1">
                                {fit === 'cover'
                                    ? t('Fills the frame and crops the image around the selected focus point.')
                                    : t('Shows the full image over a blurred background without cropping.')}
                            </p>
                        </section>

                        {/* Focus Grid (Only valid for Cover) */}
                        <div inert={fit === 'contain-blur'} className={`transition-opacity duration-300 ${fit === 'contain-blur' ? 'opacity-30 pointer-events-none grayscale' : 'opacity-100'}`}>
                            <section>
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-1">{t('Focus position')}</h3>
                                <p className="mb-3 text-[11px] leading-relaxed text-zinc-500">{t('Choose which part of the image to keep visible after cropping.')}</p>
                                <div className="grid grid-cols-3 gap-2 aspect-square">
                                    {FOCUS_OPTIONS.map(option => (
                                        <button
                                            key={option.id}
                                            type="button"
                                            aria-label={t(option.label)}
                                            title={t(option.label)}
                                            aria-pressed={focus === option.id && !customPosition}
                                            onClick={() => changeFocus(option.id)}
                                            className={`
                                                rounded-lg border flex flex-col items-center justify-center gap-1 transition-all
                                                ${focus === option.id && !customPosition
                                                    ? 'bg-blue-500 border-blue-400 text-white shadow-lg shadow-blue-500/20'
                                                    : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:border-white/10'}
                                            `}
                                        >
                                            <span className="text-current" aria-hidden="true">{option.icon}</span>
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-2 text-center text-xs font-medium text-white/50 capitalize">
                                    {customPosition ? t('Custom position') : translateFocusMode(focus)}
                                </div>
                                <div className="mt-4 space-y-3">
                                    <label className="block text-[11px] text-zinc-400">
                                        <span className="mb-1 flex justify-between"><span>{t('Horizontal crop position')}</span><span>{Math.round(position.x * 100)}%</span></span>
                                        <input type="range" min="0" max="100" value={Math.round(position.x * 100)} onChange={event => setPosition({ ...position, x: Number(event.target.value) / 100 })} aria-label={t('Horizontal crop position')} className="w-full accent-blue-500" />
                                    </label>
                                    <label className="block text-[11px] text-zinc-400">
                                        <span className="mb-1 flex justify-between"><span>{t('Vertical crop position')}</span><span>{Math.round(position.y * 100)}%</span></span>
                                        <input type="range" min="0" max="100" value={Math.round(position.y * 100)} onChange={event => setPosition({ ...position, y: Number(event.target.value) / 100 })} aria-label={t('Vertical crop position')} className="w-full accent-blue-500" />
                                    </label>
                                </div>
                            </section>

                            {/* Smart Options */}
                            <section className="mt-6">
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">{t('Automatic positioning')}</h3>
                                <div className="space-y-2">
                                    <button
                                        type="button"
                                        aria-pressed={focus === 'attention'}
                                        onClick={() => changeFocus('attention')}
                                        className={`
                                            w-full p-3 rounded-lg border flex items-center gap-3 transition-all
                                            ${focus === 'attention'
                                                ? 'bg-purple-500/20 border-purple-500 text-purple-200'
                                                : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10'}
                                        `}
                                    >
                                        <Monitor size={16} />
                                        <div className="text-left">
                                            <div className="text-xs font-bold">{t('Automatic focus')}</div>
                                            <div className="text-[10px] opacity-70">{t('Detects faces and important details to place the focus point.')}</div>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        aria-pressed={focus === 'entropy'}
                                        onClick={() => changeFocus('entropy')}
                                        className={`
                                            w-full p-3 rounded-lg border flex items-center gap-3 transition-all
                                            ${focus === 'entropy'
                                                ? 'bg-indigo-500/20 border-indigo-500 text-indigo-200'
                                                : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10'}
                                        `}
                                    >
                                        <Zap size={16} />
                                        <div className="text-left">
                                            <div className="text-xs font-bold">{t('Detail and contrast focus')}</div>
                                            <div className="text-[10px] opacity-70">{t('Keeps the most detailed, high-contrast area in view.')}</div>
                                        </div>
                                    </button>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-white/5 bg-black/20 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-colors">
                        {t('Cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className="px-6 py-2 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20 transition-all flex items-center gap-2"
                    >
                        <Check size={16} />
                        {t('Apply crop settings')}
                    </button>
                </div>
            </div>
        </div>
    );
}
