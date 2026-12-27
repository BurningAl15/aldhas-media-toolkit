// Language codes supported by Whisper. The UI displays names in its current locale.
export const WHISPER_LANGUAGES = ['en','zh','de','es','ru','ko','fr','ja','pt','tr','pl','ca','nl','ar','sv','it','id','hi','fi','vi','he','uk','el','ms','cs','ro','da','hu','ta','no','th','ur','hr','bg','lt','la','mi','ml','cy','sk','te','fa','lv','bn','sr','az','sl','kn','et','mk','br','eu','is','hy','ne','mn','bs','kk','sq','sw','gl','mr','pa','si','km','sn','yo','so','af','oc','ka','be','tg','sd','gu','am','yi','lo','uz','fo','ht','ps','tk','nn','mt','sa','lb','my','bo','tl','mg','as','tt','haw','ln','ha','ba','jw','su'] as const;
export type WhisperLanguage = typeof WHISPER_LANGUAGES[number];
export function isWhisperLanguage(value: unknown): value is WhisperLanguage {
    return typeof value === 'string' && (WHISPER_LANGUAGES as readonly string[]).includes(value);
}
