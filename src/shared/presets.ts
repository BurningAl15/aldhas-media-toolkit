import { Preset } from './types';

export const PRESETS: Record<string, Preset> = {
    // --- Store Assets (Mobile) ---
    'ios_screenshot': {
        id: 'ios_screenshot',
        label: 'iOS screenshot (6.5-inch)',
        width: 1242,
        height: 2688,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ios_6.5'
    },
    'ios_6_1': {
        id: 'ios_6_1',
        label: 'iOS screenshot (6.1-inch) / iPhone 11',
        width: 828,
        height: 1792,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ios_6.1'
    },
    'android_feature': {
        id: 'android_feature',
        label: 'Android feature graphic',
        width: 1024,
        height: 500,
        mode: 'cover',
        format: 'png',
        suffix: '_feature_graphic'
    },

    // --- Social Media ---
    'ig_post': {
        id: 'ig_post',
        label: 'Instagram post',
        width: 1080,
        height: 1080,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ig_post'
    },
    'ig_story': {
        id: 'ig_story',
        label: 'Instagram story',
        width: 1080,
        height: 1920,
        mode: 'cover',
        format: 'jpg',
        suffix: '_ig_story'
    },

    // --- Web ---
    'web_hero': {
        id: 'web_hero',
        label: 'Web hero (HD)',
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
    { name: 'App store images', presets: ['ios_screenshot', 'ios_6_1', 'android_feature'] },
    { name: 'Social media', presets: ['ig_post', 'ig_story'] },
    { name: 'Web images', presets: ['web_hero', 'web_thumb'] }
];
