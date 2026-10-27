import React from 'react';
import { useBatchStore } from '../../store/useBatchStore';
import { Image, Film, Video, Lock, Music } from 'lucide-react';
import { AppModule } from '../../../../shared/types';
import { motion } from 'framer-motion';

export function ModuleSelector() {
    const activeModule = useBatchStore(state => state.activeModule);
    const setActiveModule = useBatchStore(state => state.setActiveModule);

    const modules: { id: AppModule; label: string; icon: React.ReactNode }[] = [
        { id: 'image', label: 'Images', icon: <Image size={12} /> },
        { id: 'gif', label: 'GIFs', icon: <Film size={12} /> },
        { id: 'video', label: 'Video', icon: <Video size={12} /> },
        { id: 'audio', label: 'Audio', icon: <Music size={12} /> },
        { id: 'secure', label: 'SecurePack', icon: <Lock size={12} /> },
    ];

    return (
        <div className="px-6 py-4 border-b border-white/5">
            <div className="flex bg-black/40 p-1 rounded-xl border border-white/5" role="tablist" aria-label="Processing tools">
                {modules.map((module) => {
                    const isActive = activeModule === module.id;
                    return (
                        <button
                            key={module.id}
                            role="tab"
                            aria-selected={isActive}
                            tabIndex={isActive ? 0 : -1}
                            onClick={() => setActiveModule(module.id)}
                            onKeyDown={(event) => {
                                if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                                    event.preventDefault();
                                    const direction = event.key === 'ArrowRight' ? 1 : -1;
                                    const currentIndex = modules.findIndex(item => item.id === activeModule);
                                    const next = modules[(currentIndex + direction + modules.length) % modules.length];
                                    setActiveModule(next.id);
                                    document.getElementById(`module-tab-${next.id}`)?.focus();
                                }
                            }}
                            id={`module-tab-${module.id}`}
                            aria-controls="module-panel"
                            className={`
                                flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all relative z-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400
                                ${isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'}
                            `}
                        >
                            {isActive && (
                                <motion.div
                                    layoutId="module-selector-bg"
                                    className="absolute inset-0 bg-white/10 rounded-lg border border-white/5 shadow-inner -z-10"
                                    initial={false}
                                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                                />
                            )}
                            {module.icon}
                            {module.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
