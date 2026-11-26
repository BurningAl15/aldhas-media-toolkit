const english = {
  skip: 'Skip to content', 'nav.tools': 'Tools', 'nav.inside': 'The app', 'nav.status': 'Availability', 'nav.project': 'Availability',
  'hero.label': 'A WORKSPACE FOR YOUR FILES', 'hero.title': 'Fewer steps.<br>More time to create.', 'hero.body': 'Prepare images, adapt videos and work with audio in one desktop application. Your files are processed on your computer.', 'hero.primary': 'Explore the app', 'hero.secondary': 'Browse tools', 'hero.note': 'INDEPENDENT PROJECT · LOCAL PROCESSING', 'hero.caption': 'The image workspace', 'hero.caption2': 'Actual application screenshot',
  'statement.label': 'MADE FOR REAL WORK', 'statement.text': 'A toolbox for the tasks you do again and again: prepare, convert, review and save.',
  'inside.label': 'A LOOK INSIDE', 'inside.title': 'A clear workspace,<br>from start to finish.', 'inside.body': 'Choose your files, adjust the result and export it to your folder. No need to upload your content to a service.', 'inside.crop.title': 'Frame it your way', 'inside.crop.text': 'Adjust the crop before exporting.', 'inside.video.title': 'Prepare video for each format', 'inside.video.text': 'Adapt the aspect ratio and configure the output.',
  'tools.label': 'WHAT YOU CAN DO', 'tools.title': 'Your media, in order.', 'tools.body': 'From a single image to an entire folder, bring common tasks together in one place.', 'tool.image.type': 'IMAGES', 'tool.image.title': 'Prepare in batches', 'tool.image.body': 'Resize, crop, convert formats and remove backgrounds locally.', 'tool.video.type': 'VIDEO & GIF', 'tool.video.title': 'Adapt and convert', 'tool.video.body': 'Adjust a video’s framing, create GIFs and extract frames.', 'tool.audio.type': 'AUDIO & SPEECH', 'tool.audio.title': 'Convert and transcribe', 'tool.audio.body': 'Convert audio formats and transcribe speech on your computer after setting up Whisper.', 'tool.other.type': 'UTILITIES', 'tool.other.title': 'More ways to work', 'tool.other.body': 'Convert media to Base64 and password-protect folders with SecurePack.',
  'local.label': 'MADE FOR YOUR COMPUTER', 'local.title': 'Your files stay yours.', 'local.body': 'Media tasks are processed locally and do not require an account. Speech transcription requires whisper.cpp and a model; downloading the model requires an internet connection.', 'local.note1': 'Local processing', 'local.note2': 'No account required', 'local.note3': 'You choose where to save',
  'status.label': 'PROJECT STATUS', 'status.title': 'A toolkit in progress.', 'status.body': 'The first macOS Apple Silicon release is still being validated. The package is not yet signed or notarized; Windows and Linux packages are not ready for release.', 'status.cta': 'See the full project', 'status.note.label': 'ABOUT THE PROJECT', 'status.note.text': 'Designed and developed by Aldhair Vera to make everyday media work simpler.', 'status.github': 'GitHub profile', 'footer': 'An independent project by Aldhair Vera.', 'footer.portfolio': 'Portfolio'
};
const altEnglish = {'hero.image': 'Actual Aldha’s Media Toolkit image preparation workspace', crop: 'The application image crop editor', video: 'Vertical video export settings'};
const originals = new Map(Array.from(document.querySelectorAll('[data-i18n]'), el => [el, el.innerHTML]));
const originalAlts = new Map(Array.from(document.querySelectorAll('[data-alt]'), el => [el, el.alt]));
function setLanguage(lang) {
  const current = lang === 'en' ? 'en' : 'es';
  document.documentElement.lang = current;
  for (const [el, original] of originals) el.innerHTML = current === 'en' ? (english[el.dataset.i18n] ?? original) : original;
  for (const [el, original] of originalAlts) el.alt = current === 'en' ? (altEnglish[el.dataset.alt] ?? original) : original;
  document.querySelector('[data-aria="nav"]').setAttribute('aria-label', current === 'en' ? 'Main navigation' : 'Navegación principal');
  document.querySelectorAll('[data-set-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.setLang === current)));
  try { localStorage.setItem('aldha-toolkit-language', current); } catch (_) { /* Language switching works without storage. */ }
}
document.querySelectorAll('[data-set-lang]').forEach(button => button.addEventListener('click', () => setLanguage(button.dataset.setLang)));
let savedLanguage;
try { savedLanguage = localStorage.getItem('aldha-toolkit-language'); } catch (_) { /* Use the page default. */ }
setLanguage(savedLanguage === 'en' ? 'en' : 'es');
