# Image Prep 🎨

> **Versión 1.0.0 (Estable)** - *Lanzamiento Inicial* 🚀

**Image Prep** es una aplicación de escritorio nativa para macOS diseñada para simplificar y acelerar el flujo de trabajo de preparación de imágenes para redes sociales y web. Construida con **Electron, React, TypeScript y Sharp**, ofrece un procesamiento de imágenes de alto rendimiento completamente local y privado.

![Screenshot](https://via.placeholder.com/800x450?text=Image+Prep+Screenshot)

## ✨ Características Principales

### 🚀 Procesamiento en Lote (Batch)
- **Arrastrar y Soltar**: Agrega carpetas enteras o selecciones múltiples de imágenes.
- **Multihilo**: Utiliza `worker_threads` para procesar múltiples imágenes simultáneamente sin congelar la interfaz.
- **Soporte de Formatos**: Importa JPG, PNG, WebP, AVIF, TIFF y más.

### 📐 Redimensionado Inteligente & Presets
- **Presets Integrados**: Dimensiones optimizadas para Instagram (Post, Story), Web (Hero, Thumbnail) y Dispositivos (iOS, Android).
- **Presets Personalizados**: Crea, guarda y edita tus propias configuraciones de tamaño.
- **Modos de Ajuste**:
  - **Cover**: Recorta la imagen para llenar el espacio.
  - **Contain (Blur)**: "Smart Background" que rellena el espacio vacío con una versión desenfocada de la propia imagen (estilo TikTok/Reels).

### 🎯 Editor de Foco (Smart Focus)
- **Recorte Manual**: Haz clic en cualquier imagen para ajustar exactamente qué parte se muestra.
- **Gravedad Automática**: Alinea rápidamente al Centro, Norte, Sur, Este u Oeste.
- **Previsualización en Vivo**: Ve cómo quedará tu imagen con diferentes presets (ej. cómo se ve un Banner en formato Cuadrado).

### 🎛️ Control de Calidad y Formato
- **Salida Flexible**: Exporta a JPG, PNG (con transparencia), WebP (moderno) o AVIF (ultra-compresión).
- **Estimación en Tiempo Real**: Ve el tamaño aproximado del archivo (ej. "~250 KB") *antes* de exportar mientras ajustas el slider de calidad.
- **Limpieza de Metadatos**: Opción para eliminar datos EXIF/GPS para privacidad y reducción de peso.
- **Nombres Dinámicos**: Define patrones de renombrado como `{name}_{width}x{height}_{preset}`.

### 💎 Experiencia de Usuario (UI/UX)
- **Diseño Glassmorphic**: Interfaz moderna con efectos de desenfoque y transparencias.
- **Overlay de Progreso**: Indicador visual inmersivo durante la exportación.
- **Dark Mode**: Optimizado para trabajar con imágenes sin distracciones.

---

## 🛠️ Stack Tecnológico

- **Frontend**: React 18, TailwindCSS v4, Framer Motion, Lucide Icons.
- **Backend (Main Process)**: Electron, Node.js.
- **Procesamiento de Imágenes**: `sharp` (vía `worker_threads` para no bloquear el UI).
- **Estado**: Zustand.
- **Build System**: Vite, TypeScript, Electron-Builder.

---

## 🏗️ Deuda Técnica y Consideraciones

Aunque la aplicación es funcional y robusta, existen áreas de mejora identificadas durante el desarrollo:

1.  **Gestión de Memoria en Batchs Masivos**:
    -   *Estado Actual*: Procesar 50-100 imágenes funciona bien, pero lotes de 1000+ podrían saturar la RAM ya que mantenemos referencias en el estado de React.
    -   *Solución*: Implementar virtualización en el grid de imágenes (`react-window`) y liberar memoria de previsualizaciones no visibles.

2.  **Manejo de Errores en Workers**:
    -   *Estado Actual*: Si un worker falla catastróficamente, se reinicia, pero podría mejorarse la granularidad del reporte de error al usuario (ej. "Imagen corrupta" vs "Memoria insuficiente").

3.  **Dependencias Nativas (Sharp)**:
    -   *Consideración*: `sharp` requiere compilación nativa. Esto complica ligeramente el proceso de CI/CD si se quiere compilar para Windows/Linux desde Mac sin Docker.

---

## 🚀 Roadmap y Futuras Actualizaciones

Ideas para llevar **Image Prep** al siguiente nivel:

### 1. IA Generativa (Outpainting) 🧠
En lugar de usar "Blur" para rellenar espacios vacíos, integrar modelos de IA locales (como **LaMa** o **Stable Diffusion Nano**) para "inventar" contenido coherente en los bordes de la imagen.

### 2. Marcas de Agua (Watermarking) 💧
Añadir la capacidad de superponer logos o texto automáticamente en todas las imágenes exportadas, con controles de opacidad y posición.

### 3. Perfiles de Color (ICC) 🌈
Gestión avanzada de color para asegurar que las fotos convertidas a CMYK o perfiles específicos (P3, sRGB) se mantengan fieles a la original.

### 4. Watch Folders (Automatización) 📂
Designar una carpeta "caliente" en el escritorio. Cualquier imagen que se guarde allí sería procesada y movida automáticamente según el último preset configurado.

### 5. Comparación A/B 🆚
Vista de "antes y después" con slider deslizante para verificar la pérdida de calidad visual al comprimir fuertemente.

---

## 📦 Cómo Construir (Build)

```bash
# Instalar dependencias
npm install

# Modo Desarrollo
npm run dev

# Crear Instalador (Mac .dmg)
# IMPORTANTE: Esto limpia las carpetas dist/release antes de compilar
npm run build
```

Los artefactos de producción se generarán en la carpeta `release/`.
