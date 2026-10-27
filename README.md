# Image Prep 🎨

> **Beta · versión del paquete 1.0.0** — Imágenes, GIF y transcodificación completa de video.

**Image Prep** es una aplicación de escritorio para preparar imágenes, GIFs, video y audio, y crear archivos cifrados SecurePack. Está construida con **Electron, React, TypeScript, Sharp y FFmpeg**.

## ✨ Características Principales

### 🖼️ Módulo de Imágenes (v1.0)
- **Procesamiento Batch**: Optimiza cientos de imágenes en segundos.
- **Smart Focus**: Define el punto de interés (Cara, Objeto) y recorta automáticamente para diferentes formatos (Post, Story, Hero).
- **Modos de Ajuste**:
  - **Cover**: Recorte tradicional.
  - **Contain (Blur)**: Genera fondo desenfocado automáticamente.
- **Formatos**: JPG, PNG, WebP, AVIF.

### 🎥 Módulo de Video (v1.2)
- **Transcodificación FFmpeg**: Procesa videos localmente con FFmpeg y FFprobe incluidos en el instalador.
- **Quick Presets**:
  - **Max Optimization**: Para compartir por WhatsApp/Email (Archivos minúsculos).
  - **Balanced**: Ideal para redes sociales.
  - **High Quality**: Mantiene la calidad visual reduciendo peso.
- **Previsualización**: Vista previa de videos con thumbnails generados automáticamente.
- **Opciones Avanzadas**: Control de Bitrate, FPS, Escalado y eliminación de audio.

### 🎞️ Módulo de GIF (v1.1)
- Optimiza GIFs, crea GIFs a partir de imágenes y extrae fotogramas.
- Permite ajustar la paleta, el dithering y el esfuerzo de compresión.

### 🎧 Audio y SecurePack
- Convierte audio entre MP3, AAC, WAV, OGG y M4A, con controles de bitrate, canales y normalización.
- SecurePack comprime y cifra carpetas en archivos `.ipz`, y permite extraerlos con una contraseña.
- La eliminación de fondo usa modelos de IA incluidos en el paquete de escritorio. El primer uso no requiere descargar modelos y las imágenes se procesan localmente.

### 🛠️ Arquitectura & Rendimiento
- Los trabajos de imagen, GIF, video y audio se procesan localmente; las operaciones pesadas usan hilos separados.
- La interfaz agrupa las herramientas por módulo y mantiene una cola compartida de trabajos.
- TypeScript se usa para los tipos de la app.

---

## 🛠️ Stack Tecnológico

- **Frontend**: React 19, TailwindCSS v4, Zustand (Store), Sonner (Toasts).
- **Core**: Electron, Node.js.
- **Motores de Procesamiento**:
  - **Imágenes/GIFs**: `sharp` (vía `worker_threads`).
  - **Video**: `fluent-ffmpeg` + FFmpeg/FFprobe incluidos como recursos nativos de cada build.
- **Build**: Vite, TypeScript, Electron-Builder (con soporte ASAR Unpacked para binarios).

---

## 🏗️ Estado Actual y Deuda Técnica

1.  **Video**: Image Prep transcodifica el archivo completo. El recorte y el trimming visual aún no están disponibles; no se puede seleccionar un segmento de entrada.
2.  **Memoria**: Se ha mejorado la gestión de memoria por pestañas, pero lotes masivos de video 4K aún podrían requerir optimización de streams.

---

## 📦 Cómo Construir (Build)

```bash
# Instalar dependencias
npm install

# Modo Desarrollo
npm run dev
```

```bash
## Crear un paquete ZIP de macOS arm64
./build_release.sh --mac-arm64

# El DMG es opcional y puede requerir descargar una herramienta de electron-builder
./build_release.sh --mac-arm64 --format dmg

# Ver opciones y requisitos
./build_release.sh --help
```

El script usa el FFmpeg de Homebrew disponible en la máquina de build, comprueba que no tenga `--enable-nonfree`, empaqueta FFmpeg/FFprobe y sus dylibs, y escribe el ZIP en una carpeta nueva dentro de `release/`. No modifica la versión ni elimina builds anteriores. Actualmente solo prepara macOS arm64; Windows y Linux necesitan sus propios runtimes auditados.

La app dentro del ZIP aún no está firmada ni notarizada. macOS puede bloquearla o mostrar una advertencia al abrirla; para distribuirla públicamente con una instalación fluida se necesita una identidad válida de Apple Developer y notarización.

## Licencias y distribución

La intención del proyecto es publicarlo como software Open Source. Si mantenemos IMG.LY, la ruta recomendada es licenciar el proyecto bajo AGPL-3.0 y publicar el código fuente correspondiente; esa licencia permite que terceros también redistribuyan el programa comercialmente. El DMG anterior (`release/Image Prep-1.0.0-arm64.dmg`) contiene un FFmpeg `nonfree` y no se debe redistribuir. El nuevo script genera un candidato con FFmpeg GPLv3+ sin `--enable-nonfree`; para publicarlo aún hay que ofrecer los archivos fuente exactos y completar los demás puntos de [LICENSING_REVIEW.md](LICENSING_REVIEW.md).

- [Revisión de licencias](LICENSING_REVIEW.md): hallazgos, evidencia local y pasos necesarios antes de distribuir.
- [Avisos de terceros](THIRD_PARTY_NOTICES.md): versiones y licencias declaradas de las dependencias de producción principales.

La revisión cubre el artefacto macOS arm64 actual. Los paquetes de Windows y Linux requieren revisar por separado sus binarios y licencias antes de publicar esas builds.
