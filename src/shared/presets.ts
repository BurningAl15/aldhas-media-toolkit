import { Preset } from './types';

export const PRESETS: Record<string, Preset> = {
    // --- Store Assets (Mobile) ---
    'ios_screenshot': {
        id: 'ios_screenshot',
        label: 'iOS Screenshot (6.5")',
        width: 1242,
        height: 2688,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ios_6.5'
    },
    'ios_6_1': {
        id: 'ios_6_1',
        label: 'iOS (6.1") / iPhone 11',
        width: 828,
        height: 1792,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ios_6.1'
    },
    'android_feature': {
        id: 'android_feature',
        label: 'Android Feature Graphic',
        width: 1024,
        height: 500,
        mode: 'cover',
        format: 'png',
        suffix: '_feature_graphic'
    },

    // --- Social Media ---
    'ig_post': {
        id: 'ig_post',
        label: 'Instagram Post',
        width: 1080,
        height: 1080,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ig_post'
    },
    'ig_story': {
        id: 'ig_story',
        label: 'Instagram Story',
        width: 1080,
        height: 1920,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ig_story'
    },

    // --- Web ---
    'web_hero': {
        id: 'web_hero',
        label: 'Web Hero (HD)',
        width: 1920,
        height: 1080,
        mode: 'cover',
        format: 'webp',
        suffix: '_hero'
    },
    'web_thumb': {
        id: 'web_thumb',
        label: 'Thumbnail',
        width: 400,
        height: 300,
        mode: 'cover',
        format: 'webp',
        suffix: '_thumb'
    }
};

export const PRESET_GROUPS = [
    { name: 'Store Assets', presets: ['ios_screenshot', 'ios_6_1', 'android_feature'] },
    { name: 'Social Media', presets: ['ig_post', 'ig_story'] },
    { name: 'Web', presets: ['web_hero', 'web_thumb'] }
];
