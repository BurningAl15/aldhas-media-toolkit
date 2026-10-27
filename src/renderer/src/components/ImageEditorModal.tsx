import React, { useState } from 'react';
import { X, Check, Grid3X3, Monitor, Zap } from 'lucide-react';
import { ImageJob, FocusMode } from '../../../shared/types';
import { PRESETS } from '../../../shared/presets';
import { useBatchStore } from '../store/useBatchStore';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';

interface ImageEditorModalProps {
    job: ImageJob;
    onClose: () => void;
}

const FOCUS_OPTIONS: { id: FocusMode; label: string; icon?: React.ReactNode }[] = [
    { id: 'top-left', label: 'Top Left' },
    { id: 'top', label: 'Top' },
    { id: 'top-right', label: 'Top Right' },
    { id: 'left', label: 'Left' },
    { id: 'center', label: 'Center', icon: <Grid3X3 size={14} /> },
    { id: 'right', label: 'Right' },
    { id: 'bottom-left', label: 'Bottom Left' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'bottom-right', label: 'Bottom Right' },
];

export function ImageEditorModal({ job, onClose }: ImageEditorModalProps) {
    const dialogRef = useDialogAccessibility(onClose);
    const updateJobConfig = useBatchStore(state => state.updateJobConfig);
    const [focus, setFocus] = useState<FocusMode>(job.localConfig?.focus || 'center');
    const [fit, setFit] = useState<'cover' | 'contain' | 'contain-blur'>(job.localConfig?.fit || 'cover');
    const [previewPresetId, setPreviewPresetId] = useState<string>('ig_story');

    const handleSave = () => {
        updateJobConfig(job.id, { focus, fit });
        onClose();
    };

    // calculate object position based on focus
    const getObjectPosition = (mode: FocusMode) => {
        switch (mode) {
            case 'top-left': return '0% 0%';
            case 'top': return '50% 0%';
            case 'top-right': return '100% 0%';
            case 'left': return '0% 50%';
            case 'center': return '50% 50%';
            case 'right': return '100% 50%';
            case 'bottom-left': return '0% 100%';
            case 'bottom': return '50% 100%';
            case 'bottom-right': return '100% 100%';
            default: return '50% 50%';
        }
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
                        Adjust Focus Point
                    </h2>
                    <button type="button" onClick={onClose} aria-label="Close image editor" className="p-2 hover:bg-white/10 rounded-full text-zinc-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 flex overflow-hidden">
                    {/* Main Image Preview */}
                    <div className="flex-1 bg-black/50 p-8 flex items-center justify-center relative flex-col gap-4">

                        {/* Preview Controls */}
                        <div className="flex items-center gap-3 bg-zinc-900/80 p-2 rounded-lg border border-white/10">
                            <span className="text-xs text-zinc-400 font-medium pl-2">Preview Crop As:</span>
                            <select
                                aria-label="Preview crop preset"
                                value={previewPresetId}
                                onChange={(e) => setPreviewPresetId(e.target.value)}
                                className="bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500/50"
                            >
                                <option value="ig_post">Square (Post)</option>
                                <option value="ig_story">Vertical (Story)</option>
                                <option value="web_hero">Landscape (Hero)</option>
                                <option value="ios_screenshot">iPhone (Tall)</option>
                            </select>
                            {['entropy', 'attention'].includes(focus) && (
                                <span className="text-[10px] text-yellow-500/80 flex items-center gap-1 bg-yellow-500/10 px-2 py-0.5 rounded">
                                    <Zap size={10} /> Smart Focus simulated as Center
                                </span>
                            )}
                        </div>

                        {/* Crop Simulator Container */}
                        <div
                            className="relative shadow-2xl border border-white/10 bg-zinc-800 overflow-hidden transition-all duration-500 ease-in-out"
                            style={{
                                height: '400px',
                                aspectRatio: aspectRatio,
                                maxWidth: '100%'
                            }}
                        >
                            {/* BLUR BACKGROUND LAYER (Visible only in contain-blur mode) */}
                            {fit === 'contain-blur' && (
                                <img
                                    src={`media://${job.sourcePath}`}
                                    alt="Blur BG"
                                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-70"
                                />
                            )}

                            {/* MAIN IMAGE */}
                            <img
                                src={`media://${job.sourcePath}`}
                                alt="Crop Preview"
                                className="relative h-full w-auto mx-auto transition-all duration-300 z-10 block"
                                style={{
                                    width: '100%',
                                    objectFit: fit === 'contain-blur' ? 'contain' : 'cover',
                                    objectPosition: fit === 'contain-blur' ? 'center' : getObjectPosition(focus)
                                }}
                            />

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
                                Select the most important part of the image. This "Focus Point" will be preserved when cropping to different aspect ratios (e.g., Square or Story).
                            </p>
                        </div>

                        {/* Fit Mode Toggle */}
                        <section>
                            <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Fit Mode</h3>
                            <div className="flex bg-black/40 p-1 rounded-lg border border-white/5">
                                <button
                                    type="button"
                                    aria-pressed={fit === 'cover'}
                                    onClick={() => setFit('cover')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-all ${fit === 'cover' ? 'bg-zinc-700 text-white shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                                >
                                    Crop to Fill
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={fit === 'contain-blur'}
                                    onClick={() => setFit('contain-blur')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-all ${fit === 'contain-blur' ? 'bg-blue-600 text-white shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                                >
                                    Smart Blur
                                </button>
                            </div>
                            <p className="text-[10px] text-zinc-500 mt-2 px-1">
                                {fit === 'cover'
                                    ? "Fills the entire frame, cropping out parts of the image based on focus."
                                    : "Show full image with a blurred background fill. No cropping."}
                            </p>
                        </section>

                        {/* Focus Grid (Only valid for Cover) */}
                        <div inert={fit === 'contain-blur'} className={`transition-opacity duration-300 ${fit === 'contain-blur' ? 'opacity-30 pointer-events-none grayscale' : 'opacity-100'}`}>
                            <section>
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Manual Focus</h3>
                                <div className="grid grid-cols-3 gap-2 aspect-square">
                                    {FOCUS_OPTIONS.map(option => (
                                        <button
                                            key={option.id}
                                            type="button"
                                            aria-label={`Focus ${option.label}`}
                                            aria-pressed={focus === option.id}
                                            onClick={() => setFocus(option.id)}
                                            className={`
                                                rounded-lg border flex flex-col items-center justify-center gap-1 transition-all
                                                ${focus === option.id
                                                    ? 'bg-blue-500 border-blue-400 text-white shadow-lg shadow-blue-500/20'
                                                    : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:border-white/10'}
                                            `}
                                        >
                                            <div className={`w-2 h-2 rounded-full ${focus === option.id ? 'bg-white' : 'bg-zinc-600'}`} />
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-2 text-center text-xs font-medium text-white/50 capitalize">
                                    {focus.replace('-', ' ')}
                                </div>
                            </section>

                            {/* Smart Options */}
                            <section className="mt-6">
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Smart Focus</h3>
                                <div className="space-y-2">
                                    <button
                                        type="button"
                                        aria-pressed={focus === 'attention'}
                                        onClick={() => setFocus('attention')}
                                        className={`
                                            w-full p-3 rounded-lg border flex items-center gap-3 transition-all
                                            ${focus === 'attention'
                                                ? 'bg-purple-500/20 border-purple-500 text-purple-200'
                                                : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10'}
                                        `}
                                    >
                                        <Monitor size={16} />
                                        <div className="text-left">
                                            <div className="text-xs font-bold">Smart Auto</div>
                                            <div className="text-[10px] opacity-70">Detects faces & features</div>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        aria-pressed={focus === 'entropy'}
                                        onClick={() => setFocus('entropy')}
                                        className={`
                                            w-full p-3 rounded-lg border flex items-center gap-3 transition-all
                                            ${focus === 'entropy'
                                                ? 'bg-indigo-500/20 border-indigo-500 text-indigo-200'
                                                : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10'}
                                        `}
                                    >
                                        <Zap size={16} />
                                        <div className="text-left">
                                            <div className="text-xs font-bold">Entropy</div>
                                            <div className="text-[10px] opacity-70">Focus on detail/contrast</div>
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
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        className="px-6 py-2 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20 transition-all flex items-center gap-2"
                    >
                        <Check size={16} />
                        Apply Focus
                    </button>
                </div>
            </div>
        </div>
    );
}
