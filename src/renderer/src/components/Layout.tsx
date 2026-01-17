import React from 'react';
import { Sidebar } from './Sidebar';
import { ImageGrid } from './ImageGrid';
import { useBatchStore } from '../store/useBatchStore';
import { useState } from 'react';

export function Layout() {
    const addFiles = useBatchStore(state => state.addFiles);
    const progress = useBatchStore(state => state.progress);
    const [isDragging, setIsDragging] = useState(false);

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);

        // Electron specific file handling
        const files = Array.from(e.dataTransfer.files);
        console.log('Layout: Dropped files', files);

        const paths: string[] = [];
        for (const f of files) {
            try {
                // @ts-ignore
                const p = await window.electron.getPathForFile(f);
                if (p) paths.push(p);
            } catch (err) {
                console.error('Failed to get path for file', f.name, err);
                // Fallback for non-isolated contexts if webUtils fails?
                // @ts-ignore
                if (f.path) paths.push(f.path);
            }
        }
        console.log('Layout: Parsed paths', paths);
        if (paths.length > 0) {
            await addFiles(paths);
        }
    };

    return (
        <div
            className="flex h-screen w-screen bg-transparent text-zinc-100 overflow-hidden relative"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            {isDragging && (
                <div className="absolute inset-0 bg-blue-500/20 z-50 pointer-events-none border-4 border-blue-500 backdrop-blur-sm flex items-center justify-center">
                    <h2 className="text-3xl font-bold text-blue-100 animate-pulse">Drop images to import</h2>
                </div>
            )}
            <Sidebar />
            <main className="flex-1 flex flex-col relative">
                {/* Top Bar / Header could go here */}
                <div className="h-14 border-b border-zinc-900/50 flex items-center px-6 justify-between bg-zinc-950/50 backdrop-blur z-10">
                    <h2 className="text-sm font-medium text-zinc-400">Batch #001</h2>
                    <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-green-500"></span>
                        <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Ready</span>
                    </div>
                </div>

                <ImageGrid />

                {/* Progress Bar (Global) */}
                <div className="h-1 bg-zinc-900 w-full overflow-hidden">
                    <div
                        className="h-full bg-blue-600 transition-all duration-300 ease-out shadow-[0_0_10px_rgba(37,99,235,0.5)]"
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
            </main>
        </div>
    );
}
