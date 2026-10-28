import { VideoPlatformPreset } from './types';

export interface VideoPlatformPresetDetails {
    id: VideoPlatformPreset;
    label: string;
    description: string;
    width?: number;
    height?: number;
}

export const VIDEO_PLATFORM_PRESETS: VideoPlatformPresetDetails[] = [
    { id: 'original', label: 'Original (keep source proportions)', description: 'Keeps the original dimensions and proportions.' },
    { id: 'vertical', label: 'Vertical · TikTok / Reels / Shorts', description: 'Vertical 9:16 · 1080 × 1920', width: 1080, height: 1920 },
    { id: 'instagram-portrait', label: 'Instagram · portrait post', description: 'Instagram feed 4:5 · 1080 × 1350', width: 1080, height: 1350 },
    { id: 'instagram-square', label: 'Instagram · square post', description: 'Instagram feed 1:1 · 1080 × 1080', width: 1080, height: 1080 },
    { id: 'landscape', label: 'YouTube · landscape video', description: 'YouTube 16:9 · 1920 × 1080', width: 1920, height: 1080 },
];

export function getVideoPlatformPreset(id?: VideoPlatformPreset) {
    return VIDEO_PLATFORM_PRESETS.find(preset => preset.id === (id ?? 'original')) ?? VIDEO_PLATFORM_PRESETS[0];
}
