import React from 'react';
import { useBatchStore } from '../../store/useBatchStore';
import { Image, Film, Clapperboard, FolderLock, AudioWaveform, Binary } from 'lucide-react';
import { AppModule } from '../../../../shared/types';
import { useLocale } from '../../i18n';

export function ModuleSelector() {
    const activeModule = useBatchStore(state => state.activeModule);
    const setActiveModule = useBatchStore(state => state.setActiveModule);
    const { t } = useLocale();

    const modules: { id: AppModule; label: string; icon: React.ReactNode }[] = [
        { id: 'image', label: t('Images'), icon: <Image size={17} aria-hidden="true" /> },
        { id: 'gif', label: t('GIF'), icon: <Film size={17} aria-hidden="true" /> },
        { id: 'video', label: t('Video'), icon: <Clapperboard size={17} aria-hidden="true" /> },
        { id: 'audio', label: t('Audio'), icon: <AudioWaveform size={17} aria-hidden="true" /> },
        { id: 'secure', label: t('Encrypted archive'), icon: <FolderLock size={17} aria-hidden="true" /> },
        { id: 'base64', label: t('Base64'), icon: <Binary size={17} aria-hidden="true" /> },
    ];

    return (
        <nav className="module-nav min-w-0 flex-1 px-2" aria-label={t('Processing tools')}>
            <div className="flex items-stretch" role="tablist" aria-label={t('Processing tools')}>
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
                                if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
                                    event.preventDefault();
                                    const currentIndex = modules.findIndex(item => item.id === activeModule);
                                    const direction = event.key === 'ArrowRight' ? 1 : -1;
                                    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? modules.length - 1 : (currentIndex + direction + modules.length) % modules.length;
                                    const next = modules[nextIndex];
                                    setActiveModule(next.id);
                                    document.getElementById(`module-tab-${next.id}`)?.focus();
                                }
                            }}
                            id={`module-tab-${module.id}`}
                            aria-controls="module-panel"
                            title={module.label}
                            className={`module-tab ${isActive ? 'module-tab-active' : ''}`}
                        >
                            {module.icon}
                            <span>{module.label}</span>
                        </button>
                    );
                })}
            </div>
        </nav>
    );
}
