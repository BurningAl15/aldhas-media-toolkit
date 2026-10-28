import { create } from 'zustand';

export interface VideoFrame {
    path: string;
    timestampSeconds: number;
    fileName: string;
}

export interface TranscriptSegment {
    start: number;
    end: number;
    text: string;
}

interface VideoReviewState {
    sourcePath: string | null;
    destination: string | null;
    durationSeconds: number;
    frames: VideoFrame[];
    segments: TranscriptSegment[];
    tool: 'convert' | 'review';
    busy: 'idle' | 'loading' | 'frames' | 'transcribing';
    error: string | null;
    setTool: (tool: 'convert' | 'review') => void;
    setSource: (path: string | null) => Promise<void>;
    setDestination: (path: string | null) => void;
    setFrames: (frames: VideoFrame[]) => void;
    setSegments: (segments: TranscriptSegment[]) => void;
    setBusy: (busy: VideoReviewState['busy']) => void;
    setError: (error: string | null) => void;
}

export const useVideoReviewStore = create<VideoReviewState>((set) => ({
    sourcePath: null,
    destination: null,
    durationSeconds: 0,
    frames: [],
    segments: [],
    tool: 'convert',
    busy: 'idle',
    error: null,
    setTool: tool => set({ tool }),
    setSource: async sourcePath => {
        if (!sourcePath) {
            set({ sourcePath: null, durationSeconds: 0, frames: [], segments: [], error: null, busy: 'idle' });
            return;
        }
        set({ sourcePath, durationSeconds: 0, frames: [], segments: [], error: null, busy: 'loading' });
        try {
            const metadata = await window.electron.scanImage(sourcePath);
            set({ durationSeconds: metadata.duration || 0, busy: 'idle' });
        } catch (error) {
            set({ busy: 'idle', error: error instanceof Error ? error.message : 'No se pudo leer el video.' });
        }
    },
    setDestination: destination => set({ destination }),
    setFrames: frames => set({ frames }),
    setSegments: segments => set({ segments }),
    setBusy: busy => set({ busy }),
    setError: error => set({ error }),
}));

export function formatTimestamp(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const remainder = total % 60;
    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
        : `${minutes}:${String(remainder).padStart(2, '0')}`;
}
