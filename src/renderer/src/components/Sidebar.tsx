import React, { useState } from 'react';
import { Settings2, FolderOpen, Zap, Trash2, Sliders, CheckCircle, Loader2, Play, Layers } from 'lucide-react';
import { useBatchStore } from '../store/useBatchStore';
import { BatchConfig, Preset } from '../../../shared/types';
import { PRESET_GROUPS, PRESETS } from '../../../shared/presets';
import { Plus, X, Save } from 'lucide-react';

export function Sidebar() {
    const jobs = useBatchStore(state => state.jobs);
    const startProcessing = useBatchStore(state => state.startProcessing);
    const status = useBatchStore(state => state.status);

    // Local State
    const [quality, setQuality] = useState(80);
    const [format, setFormat] = useState<'auto' | 'jpg' | 'png' | 'webp'>('auto');
    const [stripMetadata, setStripMetadata] = useState(true);
    const [destination, setDestination] = useState<string | null>(null);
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
                        maintainTransparency: true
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
    }, [jobs, quality, format, stripMetadata, selectedPresets, filenamePattern, customPresets]);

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
            label: newPreset.name || 'Untitled',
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

    const handleExport = async () => {
        if (jobs.length === 0) return;
        if (!destination) {
            alert('Please select an output folder');
            return;
        }

        const config: BatchConfig = {
            id: crypto.randomUUID(),
            destinationFolder: destination,
            targetPresets: selectedPresets.length > 0 ? selectedPresets : [],
            customDefinitions: customPresets, // Pass the full list of custom defs so worker can look them up
            globalOutput: {
                format: format,
                quality: quality,
                removeMetadata: stripMetadata,
                filenamePattern: filenamePattern,
                maintainTransparency: true
            },
            strategy: 'overwrite',
            concurrency: 2
        };

        await startProcessing(config);
    };

    const isProcessing = status === 'processing';

    return (
        <aside className="w-80 h-full bg-zinc-900/60 backdrop-blur-xl border-r border-white/5 flex flex-col z-20 shadow-2xl relative">
            {/* Header */}
            <div
                className="h-14 border-b border-white/5 flex items-center pl-24 pr-6 gap-3 bg-gradient-to-r from-transparent to-white/5 select-none"
                style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
            >
                <div className="p-1.5 bg-gradient-to-br from-pink-500 to-violet-600 rounded-lg shadow-lg shadow-pink-500/20">
                    <Sliders size={18} className="text-white" />
                </div>
                <h1 className="font-bold text-lg bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
                    Image Prep
                </h1>
            </div>

            <div className="flex-1 p-6 space-y-8 overflow-y-auto">
                {/* Destination Section */}
                <section>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        Output Folder
                    </h3>
                    <div
                        onClick={handleSelectFolder}
                        className="group p-4 bg-black/40 hover:bg-black/60 border border-white/5 hover:border-white/20 rounded-xl transition-all cursor-pointer relative overflow-hidden active:scale-95 shadow-inner"
                    >
                        <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                        <div className="flex items-center gap-3 relative z-10">
                            <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:text-blue-300 transition-colors shadow-lg shadow-blue-900/10">
                                <FolderOpen size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-zinc-200 truncate group-hover:text-white transition-colors">
                                    {destination ? destination.split('/').pop() : 'Select Folder'}
                                </p>
                                <p className="text-xs text-zinc-500 truncate group-hover:text-zinc-400 transition-colors">
                                    {destination || 'No destination set'}
                                </p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Presets Section */}
                <section>
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Presets</h3>
                        <button
                            onClick={() => setIsCreating(true)}
                            className="bg-white/5 hover:bg-white/10 p-1 rounded text-zinc-400 hover:text-white transition-colors"
                            title="Create Custom Preset"
                        >
                            <Plus size={14} />
                        </button>
                    </div>

                    {/* Creation Form */}
                    {isCreating && (
                        <div className="mb-4 p-3 bg-zinc-800/80 rounded-lg border border-blue-500/30 animate-in fade-in slide-in-from-top-2">
                            <div className="space-y-2">
                                <input
                                    type="text"
                                    placeholder="Preset Name"
                                    className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none"
                                    value={newPreset.name}
                                    onChange={e => setNewPreset({ ...newPreset, name: e.target.value })}
                                />
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <input
                                            type="number"
                                            placeholder="W"
                                            className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none pl-6"
                                            value={newPreset.width}
                                            onChange={e => setNewPreset({ ...newPreset, width: Number(e.target.value) })}
                                        />
                                        <span className="absolute left-2 top-1.5 text-[10px] text-zinc-500">W</span>
                                    </div>
                                    <div className="relative flex-1">
                                        <input
                                            type="number"
                                            placeholder="H"
                                            className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white focus:border-blue-500/50 outline-none pl-6"
                                            value={newPreset.height}
                                            onChange={e => setNewPreset({ ...newPreset, height: Number(e.target.value) })}
                                        />
                                        <span className="absolute left-2 top-1.5 text-[10px] text-zinc-500">H</span>
                                    </div>
                                </div>
                                <div className="flex justify-end gap-2 mt-2">
                                    <button onClick={() => setIsCreating(false)} className="p-1 hover:bg-white/10 rounded"><X size={14} className="text-zinc-400" /></button>
                                    <button onClick={handleSavePreset} disabled={!newPreset.name} className="p-1 bg-blue-500/20 hover:bg-blue-500/40 text-blue-400 rounded"><Save size={14} /></button>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="space-y-4">
                        {/* Custom Group */}
                        {customPresets.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-[10px] text-blue-400 font-semibold px-1">My Presets</p>
                                <div className="grid grid-cols-1 gap-2">
                                    {customPresets.map(preset => (
                                        <div
                                            key={preset.id}
                                            onClick={() => togglePreset(preset.id)}
                                            className={`
                                                relative p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 group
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
                                                    <span className="text-xs font-medium capitalize truncate">{preset.label}</span>
                                                    <span className="text-[10px] text-zinc-500">{preset.width} x {preset.height}</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={(e) => handleEditPreset(preset, e)}
                                                    className="p-1 hover:bg-blue-500/20 hover:text-blue-400 rounded"
                                                    title="Edit"
                                                >
                                                    <Settings2 size={12} />
                                                </button>
                                                <button
                                                    onClick={(e) => handleDeletePreset(preset.id, e)}
                                                    className="p-1 hover:bg-red-500/20 hover:text-red-400 rounded"
                                                    title="Delete"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {PRESET_GROUPS.map(group => (
                            <div key={group.name} className="space-y-2">
                                <p className="text-[10px] text-zinc-600 font-semibold px-1">{group.name}</p>
                                <div className="grid grid-cols-1 gap-2">
                                    {group.presets.map(presetId => {
                                        const preset = PRESETS[presetId];
                                        return (
                                            <div
                                                key={presetId}
                                                onClick={() => togglePreset(presetId)}
                                                className={`
                                                    relative p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3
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
                                                        <span className="text-xs font-medium capitalize">{preset?.label || presetId.replace(/_/g, ' ')}</span>
                                                        <span className="text-[10px] text-zinc-500">{preset ? `${preset.width} x ${preset.height}` : ''}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Quality Section */}
                <section>
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Output Format</h3>
                    </div>

                    <div className="space-y-4">
                        {/* Format Dropdown */}
                        <div className="relative">
                            <select
                                value={format}
                                onChange={(e) => setFormat(e.target.value as any)}
                                className="w-full bg-black/40 border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-blue-500/50 appearance-none cursor-pointer"
                            >
                                <option value="auto">Auto (Smart)</option>
                                <option value="jpg">JPG (Photos)</option>
                                <option value="png">PNG (Transparent)</option>
                                <option value="webp">WebP (Modern)</option>
                                <option value="avif">AVIF (Ultra-small)</option>
                            </select>
                            <div className="absolute right-3 top-3 pointer-events-none text-zinc-500">
                                <Layers size={14} />
                            </div>
                        </div>

                        {/* Filename Pattern */}
                        <div className="space-y-2">
                            <div className="flex justify-between">
                                <span className="text-xs text-zinc-500">Filename Pattern</span>
                                <span className="text-[10px] text-zinc-600 cursor-help" title="{name}, {w}, {h}, {date}">Variables: {'{name}'}</span>
                            </div>

                            <input
                                type="text"
                                value={filenamePattern}
                                onChange={(e) => setFilenamePattern(e.target.value)}
                                className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-zinc-300 focus:border-blue-500/50 outline-none"
                                placeholder="{name}{suffix}"
                            />

                            {/* Live Preview */}
                            <div className="p-2 bg-white/5 rounded border border-white/5 flex items-center gap-2">
                                <span className="text-[10px] text-zinc-500 uppercase">Preview:</span>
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
                                <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Quality</h3>
                                <div className="flex items-center gap-2">
                                    {/* Size Estimate */}
                                    {jobs.length > 0 && (
                                        <div className={`px-2 py-0.5 rounded text-[10px] border flex items-center gap-1.5 transition-colors duration-300 ${isEstimating ? 'bg-zinc-800 border-zinc-700 text-zinc-400' : 'bg-blue-500/10 border-blue-500/20 text-blue-400'}`}>
                                            {isEstimating ? (
                                                <>
                                                    <Loader2 size={10} className="animate-spin" />
                                                    <span>Est...</span>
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
                                    type="range"
                                    min="10"
                                    max="100"
                                    value={quality}
                                    onChange={(e) => setQuality(Number(e.target.value))}
                                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:accent-blue-400 ring-offset-2 ring-offset-zinc-900 focus:ring-2 ring-blue-500/50"
                                />
                            </div>
                        </section>
                    </div>
                </section>

                {/* Optimization Section */}
                <section>
                    <h3 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-3">Optimization</h3>
                    <div className="space-y-3">
                        <label className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/5 cursor-pointer hover:bg-white/10 transition-colors group">
                            <span className="text-sm text-zinc-300 group-hover:text-white transition-colors">Strip Metadata</span>
                            <div
                                className={`w-11 h-6 rounded-full p-1 transition-colors duration-300 ${stripMetadata ? 'bg-gradient-to-r from-emerald-500 to-green-500' : 'bg-zinc-700'}`}
                                onClick={(e) => { e.preventDefault(); setStripMetadata(!stripMetadata); }}
                            >
                                <div className={`w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-300 ${stripMetadata ? 'translate-x-5' : 'translate-x-0'}`} />
                            </div>
                        </label>
                    </div>
                </section>
            </div>

            {/* Footer / Action */}
            <div className="p-6 border-t border-white/5 bg-black/20 backdrop-blur-md">
                <button
                    onClick={handleExport}
                    disabled={isProcessing || jobs.length === 0 || !destination}
                    className={`
                        w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-xl transition-all duration-300
                        ${isProcessing || jobs.length === 0 || !destination
                            ? 'bg-zinc-800/50 text-zinc-600 cursor-not-allowed border border-white/5'
                            : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:scale-[1.02] active:scale-[0.98] text-white shadow-blue-500/20 hover:shadow-blue-500/40 border border-white/10'
                        }
                    `}
                >
                    {isProcessing ? (
                        <>
                            <Loader2 size={20} className="animate-spin" />
                            <span>Processing...</span>
                        </>
                    ) : (
                        <>
                            <Zap size={20} className={jobs.length > 0 && destination ? 'fill-yellow-300 text-yellow-100' : ''} />
                            <span>Export {jobs.length > 0 ? `${jobs.length} Images` : ''}</span>
                        </>
                    )}
                </button>
            </div>
        </aside>
    );
}
