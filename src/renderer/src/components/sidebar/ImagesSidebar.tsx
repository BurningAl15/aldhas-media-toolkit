import React, { useState, useEffect } from 'react';
import { FolderOpen, Plus, X, Save, CheckCircle, Settings2, Trash2, Layers, Loader2 } from 'lucide-react';
import { useBatchStore } from '../../store/useBatchStore';
import { BatchConfig, Preset } from '../../../../shared/types';
import { PRESET_GROUPS, PRESETS } from '../../../../shared/presets';
import { useLocale } from '../../i18n';

interface ImagesSidebarProps {
    destination: string | null;
    setDestination: (path: string | null) => void;
    onExportReady: (exportFn: () => Promise<void>) => void;
    setCanExport: (canExport: boolean) => void;
}

export function ImagesSidebar({ destination, setDestination, onExportReady, setCanExport }: ImagesSidebarProps) {
    const { t } = useLocale();
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);

    useEffect(() => {
        setCanExport(jobs.length > 0 && !!destination);
    }, [jobs.length, destination, setCanExport]);

    // Local State
    const [quality, setQuality] = useState(80);
    const [format, setFormat] = useState<'auto' | 'jpg' | 'png' | 'webp'>('auto');
    const [stripMetadata, setStripMetadata] = useState(true);
    const [removeBackground, setRemoveBackground] = useState(false);
    const [selectedPresets, setSelectedPresets] = useState<string[]>(['ig_post']); // Default selection
    const [filenamePattern, setFilenamePattern] = useState('{name}');

    // Custom Presets State
    const [customPresets, setCustomPresets] = useState<Preset[]>(() => {
        const saved = localStorage.getItem('custom_presets');
        return saved ? JSON.parse(saved) : [];
    });
    const [isCreating, setIsCreating] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [newPreset, setNewPreset] = useState({ name: '', width: 1080, height: 1080 });

    // Size Estimation
    const [estimatedSize, setEstimatedSize] = useState<number | null>(null);
    const [isEstimating, setIsEstimating] = useState(false);

    // Debounce effect for estimation
    React.useEffect(() => {
        if (jobs.length === 0) {
            setEstimatedSize(null);
            return;
        }

        const activeJob = jobs[0];
        const timer = setTimeout(async () => {
            setIsEstimating(true);
            try {
                // @ts-ignore
                const size = await window.electron.estimateSize(activeJob, {
                    targetPresets: selectedPresets.length > 0 ? selectedPresets : [],
                    destinationFolder: '', // Not used for estimate
                    globalOutput: {
                        format,
                        quality,
                        removeMetadata: stripMetadata,
                        filenamePattern: filenamePattern,
                        maintainTransparency: true,
                        removeBackground // Pass to estimate too (though estimate might ignore it or we should account for it)
                    },
                    customDefinitions: customPresets,
                    strategy: 'overwrite'
                });
                setEstimatedSize(size);
            } catch (err) {
                console.error('Estimation failed', err);
            } finally {
                setIsEstimating(false);
            }
        }, 600); // 600ms debounce

        return () => clearTimeout(timer);
    }, [jobs, quality, format, stripMetadata, removeBackground, selectedPresets, filenamePattern, customPresets]);

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const handleEditPreset = (preset: Preset, e: React.MouseEvent) => {
        e.stopPropagation();
        setNewPreset({ name: preset.label, width: preset.width || 1080, height: preset.height || 1080 });
        setEditingId(preset.id);
        setIsCreating(true);
    };

    const handleSavePreset = () => {
        const id = editingId || `custom_${Date.now()}`;
        const preset: Preset = {
            id,
            label: newPreset.name || t('Custom size'),
            width: newPreset.width,
            height: newPreset.height,
            mode: 'cover',
            format: 'auto',
            suffix: `_${(newPreset.name || 'custom').toLowerCase().replace(/\s+/g, '_')}`
        };

        const updated = editingId
            ? customPresets.map(p => p.id === editingId ? preset : p)
            : [...customPresets, preset];

        setCustomPresets(updated);
        localStorage.setItem('custom_presets', JSON.stringify(updated));

        // Reset
        setIsCreating(false);
        setEditingId(null);
        setNewPreset({ name: '', width: 1080, height: 1080 });
    };

    const handleDeletePreset = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const updated = customPresets.filter(p => p.id !== id);
        setCustomPresets(updated);
        localStorage.setItem('custom_presets', JSON.stringify(updated));
        setSelectedPresets(prev => prev.filter(p => p !== id));
    };

    const handleSelectFolder = async () => {
        // @ts-ignore
        const path = await window.electron.selectFolder();
        if (path) setDestination(path);
    };

    const togglePreset = (id: string) => {
        setSelectedPresets(prev =>
            prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]
        );
    };

    // Register export function to parent
    React.useEffect(() => {
        onExportReady(async () => {
            if (jobs.length === 0) return;
            if (!destination) {
                alert(t('Choose an output folder first.'));
                return;
            }

            const config: BatchConfig = {
                id: crypto.randomUUID(),
                destinationFolder: destination,
                targetPresets: selectedPresets.length > 0 ? selectedPresets : [],
                customDefinitions: customPresets,
                globalOutput: {
                    format: format,
                    quality: quality,
                    removeMetadata: stripMetadata,
                    filenamePattern: filenamePattern,
                    maintainTransparency: true,
                    removeBackground
                },
                strategy: 'overwrite',
                concurrency: 2
            };

            await startProcessing(config);
        });
    }, [destination, selectedPresets, customPresets, format, quality, stripMetadata, removeBackground, filenamePattern, jobs, startProcessing]);


    return (
        <div className="flex-1 min-h-0 p-5 space-y-5 overflow-y-auto">
            {/* Destination Section */}
            <section>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-[0.14em] mb-2 flex items-center gap-2">
                    {t('Save to')}
                </h3>
                <button
                    type="button"
                    aria-label={destination ? t('Change output folder') : t('Choose output folder')}
                    onClick={handleSelectFolder}
                    className="group w-full text-left p-3 bg-black/25 hover:bg-black/45 border border-white/[0.08] hover:border-white/20 rounded-xl transition-colors relative overflow-hidden focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                    <div className="flex items-center gap-3 relative z-10">
                        <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:text-blue-300 transition-colors">
                            <FolderOpen size={18} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-200 truncate group-hover:text-white transition-colors">
                                {destination ? destination.split('/').pop() : t('Select folder')}
                            </p>
                            <p className="text-xs text-zinc-400 truncate group-hover:text-zinc-400 transition-colors">
                                {destination || t('No destination selected')}
                            </p>
                        </div>
                    </div>
                </button>
            </section>

            {/* Presets Section */}
            <section>
                <div className="flex justify-between items-center mb-2">
                    <div>
                        <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-[0.14em]">{t('Output presets')}</h3>
                        <p className="mt-1 text-[11px] text-zinc-400">{selectedPresets.length ? t('{{count}} selected', { count: selectedPresets.length }) : t('Choose output sizes')}</p>
                    </div>
                    <button
                        onClick={() => setIsCreating(true)}
                        aria-label={t('Create custom size')}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center bg-white/5 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white transition-colors"
                        title={t('Create custom size')}
                    >
                        <Plus size={14} />
                    </button>
                </div>

                {/* Creation Form */}
                {isCreating && (
                    <div className="mb-4 p-3 bg-zinc-800/80 rounded-lg border border-blue-500/30 animate-in fade-in slide-in-from-top-2">
                        <div className="space-y-2">
                            <input
                                aria-label={t('Custom size name')}
                                type="text"
                                placeholder={t('Custom size name')}
                                className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none"
                                value={newPreset.name}
                                onChange={e => setNewPreset({ ...newPreset, name: e.target.value })}
                            />
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <input
                                        aria-label={t('Width in pixels')}
                                        type="number"
                                        placeholder={t('Width')}
                                        className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none pl-6"
                                        value={newPreset.width}
                                        onChange={e => setNewPreset({ ...newPreset, width: Number(e.target.value) })}
                                    />
                                    <span className="absolute left-2 top-1.5 text-[11px] text-zinc-400">{t('W')}</span>
                                </div>
                                <div className="relative flex-1">
                                    <input
                                        aria-label={t('Height in pixels')}
                                        type="number"
                                        placeholder={t('Height')}
                                        className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none pl-6"
                                        value={newPreset.height}
                                        onChange={e => setNewPreset({ ...newPreset, height: Number(e.target.value) })}
                                    />
                                    <span className="absolute left-2 top-1.5 text-[11px] text-zinc-400">{t('H')}</span>
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 mt-2">
                                <button type="button" onClick={() => setIsCreating(false)} aria-label={t('Cancel')} title={t('Cancel')} className="p-1 hover:bg-white/10 rounded"><X size={14} className="text-zinc-400" /></button>
                                <button type="button" onClick={handleSavePreset} disabled={!newPreset.name} aria-label={t('Save custom size')} title={t('Save custom size')} className="p-1 bg-blue-500/20 hover:bg-blue-500/40 text-blue-400 rounded"><Save size={14} /></button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="space-y-2">
                    {/* Custom Group */}
                    {customPresets.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[11px] text-blue-400 font-semibold px-1">{t('My custom sizes')}</p>
                            <div className="grid grid-cols-1 gap-2">
                                {customPresets.map(preset => (
                                    <div
                                        key={preset.id}
                                        role="checkbox"
                                        aria-checked={selectedPresets.includes(preset.id)}
                                        aria-label={t('{{name}}, {{width}} by {{height}} pixels', { name: t(preset.label), width: preset.width || 0, height: preset.height || 0 })}
                                        tabIndex={0}
                                        onClick={() => togglePreset(preset.id)}
                                        onKeyDown={event => {
                                            if (event.target !== event.currentTarget) return;
                                            if (event.key === ' ' || event.key === 'Enter') {
                                                event.preventDefault();
                                                togglePreset(preset.id);
                                            }
                                        }}
                                        className={`
                                            relative p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 group focus-visible:ring-2 focus-visible:ring-blue-400
                                            ${selectedPresets.includes(preset.id)
                                                ? 'bg-blue-500/10 border-blue-500/50 text-blue-100 shadow-lg shadow-blue-500/10'
                                                : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:border-white/10'}
                                        `}
                                    >
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            <div className={`
                                                min-w-[16px] h-4 rounded border flex items-center justify-center transition-colors
                                                ${selectedPresets.includes(preset.id) ? 'bg-blue-500 border-blue-500' : 'border-zinc-600'}
                                            `}>
                                                {selectedPresets.includes(preset.id) && <CheckCircle size={10} className="text-white" />}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xs font-medium truncate">{t(preset.label)}</span>
                                                <span className="text-[11px] text-zinc-400">{preset.width} x {preset.height}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                                            <button
                                                type="button"
                                                aria-label={t('Edit {{name}}', { name: t(preset.label) })}
                                                onClick={(e) => handleEditPreset(preset, e)}
                                                className="p-1 hover:bg-blue-500/20 hover:text-blue-400 rounded"
                                                title={t('Edit')}
                                            >
                                                <Settings2 size={12} />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={t('Delete {{name}}', { name: t(preset.label) })}
                                                onClick={(e) => handleDeletePreset(preset.id, e)}
                                                className="p-1 hover:bg-red-500/20 hover:text-red-400 rounded"
                                                title={t('Delete')}
                                            >
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {PRESET_GROUPS.map(group => {
                        const selectedCount = group.presets.filter(id => selectedPresets.includes(id)).length;
                        const groupName = t(group.name);
                        return (
                        <details key={group.name} className="preset-group" open={selectedCount > 0}>
                                <summary><span>{groupName}</span><span className="preset-count">{selectedCount ? t('{{count}} selected', { count: selectedCount }) : group.presets.length}</span></summary>
                            <div className="mt-2 grid grid-cols-1 gap-1.5">
                                {group.presets.map(presetId => {
                                    const preset = PRESETS[presetId];
                                    return (
                                        <div
                                            key={presetId}
                                            role="checkbox"
                                            aria-checked={selectedPresets.includes(presetId)}
                                            aria-label={t('{{name}}, {{width}} by {{height}} pixels', { name: t(preset?.label || presetId.replace(/_/g, ' ')), width: preset?.width || 0, height: preset?.height || 0 })}
                                            tabIndex={0}
                                            onClick={() => togglePreset(presetId)}
                                            onKeyDown={event => {
                                                if (event.key === ' ' || event.key === 'Enter') {
                                                    event.preventDefault();
                                                    togglePreset(presetId);
                                                }
                                            }}
                                            className={`
                                                relative p-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-3 focus-visible:ring-2 focus-visible:ring-blue-400
                                                ${selectedPresets.includes(presetId)
                                                    ? 'bg-blue-500/10 border-blue-500/50 text-blue-100 shadow-lg shadow-blue-500/10'
                                                    : 'bg-white/5 border-white/5 text-zinc-400 hover:bg-white/10 hover:border-white/10'}
                                            `}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`
                                                    w-4 h-4 rounded border flex items-center justify-center transition-colors
                                                    ${selectedPresets.includes(presetId) ? 'bg-blue-500 border-blue-500' : 'border-zinc-600'}
                                                `}>
                                                    {selectedPresets.includes(presetId) && <CheckCircle size={10} className="text-white" />}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-xs font-medium">{t(preset?.label || presetId.replace(/_/g, ' '))}</span>
                                                    <span className="text-[11px] text-zinc-400">{preset ? `${preset.width} x ${preset.height}` : ''}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </details>
                    );})}
                </div>
            </section>

            {/* Quality Section */}
            <section>
                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{t('Output file format')}</h3>
                </div>

                <div className="space-y-4">
                    {/* Format Dropdown */}
                    <div className="relative">
                        <select
                            aria-label={t('Output file format')}
                            value={format}
                            onChange={(e) => setFormat(e.target.value as any)}
                            className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-blue-500/50 appearance-none cursor-pointer"
                        >
                            <option value="auto">{t('Automatic (recommended)')}</option>
                            <option value="jpg">{t('JPG · smaller files for photos')}</option>
                            <option value="png">{t('PNG · keeps transparency')}</option>
                            <option value="webp">{t('WebP · modern web format')}</option>
                            <option value="avif">{t('AVIF · smallest files')}</option>
                        </select>
                        <div className="absolute right-3 top-3 pointer-events-none text-zinc-400">
                            <Layers size={14} />
                        </div>
                    </div>

                    {/* Filename Pattern */}
                    <div className="space-y-2">
                        <div className="flex justify-between">
                            <span className="text-xs text-zinc-400">{t('File name pattern')}</span>
                            <span className="text-[11px] text-zinc-500 cursor-help" title={t('Available variables: {name}, {w}, {h}, {date}, {suffix}')}>{t('Available variables')}</span>
                        </div>

                        <input
                            aria-label={t('File name pattern')}
                            type="text"
                            value={filenamePattern}
                            onChange={(e) => setFilenamePattern(e.target.value)}
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-zinc-300 focus:border-blue-500/50 outline-none"
                            placeholder="{name}{suffix}"
                        />

                        {/* Live Preview */}
                        <div className="p-2 bg-white/5 rounded border border-white/5 flex items-center gap-2">
                            <span className="text-[11px] text-zinc-400 uppercase">{t('Preview')}:</span>
                            <span className="text-xs text-green-400 font-mono truncate">
                                {filenamePattern
                                    .replace('{name}', jobs[0] ? jobs[0].sourcePath.split('/').pop()?.split('.')[0] || 'photo' : 'photo')
                                    .replace('{w}', '1080')
                                    .replace('{h}', '1920')
                                    .replace('{date}', new Date().toISOString().slice(0, 10))
                                }
                                {selectedPresets.length > 0 ? (PRESETS[selectedPresets[0]]?.suffix || '') : ''}
                                .{format === 'auto' ? 'jpg' : format}
                            </span>
                        </div>
                    </div>

                    {/* Quality Slider */}
                    <section>
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">{t('Image quality')}</h3>
                            <div className="flex items-center gap-2">
                                {/* Size Estimate */}
                                {jobs.length > 0 && (
                                    <div className={`px-2 py-0.5 rounded text-[11px] border flex items-center gap-1.5 transition-colors duration-300 ${isEstimating ? 'bg-zinc-800 border-zinc-700 text-zinc-400' : 'bg-blue-500/10 border-blue-500/20 text-blue-400'}`}>
                                        {isEstimating ? (
                                            <>
                                                <Loader2 size={10} className="animate-spin" />
                                                <span>{t('Estimating…')}</span>
                                            </>
                                        ) : (
                                            <span>~{estimatedSize ? formatBytes(estimatedSize) : '...'}</span>
                                        )}
                                    </div>
                                )}

                                <span className={`text-xs font-mono px-2 py-0.5 rounded border ${quality > 90 ? 'text-green-400 border-green-500/20 bg-green-500/10' : 'text-blue-400 border-blue-500/20 bg-blue-500/10'}`}>
                                    {quality}%
                                </span>
                            </div>
                        </div>
                        <div className="px-1 py-2">
                            <input
                                aria-label={t('Image quality')}
                                type="range"
                                min="10"
                                max="100"
                                value={quality}
                                onChange={(e) => setQuality(Number(e.target.value))}
                                className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400 ring-offset-2 ring-offset-zinc-900 focus:ring-2 ring-blue-500/50"
                            />
                            <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">{t('Higher quality can create larger files. This setting affects lossy formats.')}</p>
                        </div>
                    </section>
                </div>
            </section>

            {/* Optimization Section */}
            <details className="settings-disclosure">
                <summary><span>{t('Image optimization')}</span><span className="disclosure-hint">{t('Metadata · background')}</span></summary>
                <div className="mt-3 space-y-3">
                    <button type="button" role="switch" aria-checked={stripMetadata} aria-label={t('Remove metadata')} onClick={() => setStripMetadata(!stripMetadata)} className="w-full text-left flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors group focus-visible:ring-2 focus-visible:ring-emerald-400">
                        <span className="text-sm text-zinc-300 group-hover:text-white transition-colors">{t('Remove metadata')}</span>
                        <span className={`w-11 h-6 rounded-full p-1 transition-colors duration-300 ${stripMetadata ? 'bg-gradient-to-r from-emerald-500 to-green-500' : 'bg-zinc-700'}`}>
                            <div className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-300 ${stripMetadata ? 'translate-x-5' : 'translate-x-0'}`} />
                        </span>
                    </button>
                    <p className="-mt-2 px-3 text-[11px] leading-relaxed text-zinc-400">{t('Removes embedded camera, date, and location details from output files.')}</p>

                    <button type="button" role="switch" aria-checked={removeBackground} aria-label={t('Remove background')} onClick={() => setRemoveBackground(!removeBackground)} className="w-full text-left flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 hover:bg-white/10 transition-colors group focus-visible:ring-2 focus-visible:ring-purple-400">
                        <span className="text-sm text-zinc-300 group-hover:text-white transition-colors flex items-center gap-2">
                            {t('Remove background')} <span className="px-1.5 py-0.5 rounded text-[11px] bg-purple-500/20 text-purple-300 border border-purple-500/30">AI</span>
                        </span>
                        <span className={`w-11 h-6 rounded-full p-1 transition-colors duration-300 ${removeBackground ? 'bg-gradient-to-r from-purple-500 to-pink-500' : 'bg-zinc-700'}`}>
                            <div className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-300 ${removeBackground ? 'translate-x-5' : 'translate-x-0'}`} />
                        </span>
                    </button>
                    <p className="-mt-2 px-3 text-[11px] leading-relaxed text-zinc-400">{t('Uses the bundled local AI model')}</p>
                </div>
            </details>
        </div>
    );
}
