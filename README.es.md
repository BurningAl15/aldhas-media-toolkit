# Aldha's Media Toolkit

[English](README.md) · [Español](README.es.md)

Aldha's Media Toolkit es una aplicación de escritorio para preparar imágenes, GIF, videos y audio, y crear archivos cifrados con contraseña. Está construida con Electron, React, TypeScript, Sharp y FFmpeg.

> **Estado del proyecto:** en desarrollo activo. Este documento describe la implementación actual; todavía hay flujos que requieren pruebas manuales antes del lanzamiento.

> **Licencia:** el código propio se distribuye como software libre bajo GNU Affero General Public License v3.0 únicamente (AGPL-3.0-only). La distribución pública de binarios aún depende de completar las obligaciones sobre fuentes y avisos de componentes de terceros.

## Funciones de la aplicación

### Imágenes

- Procesa varias imágenes en un mismo lote.
- Cambia el tamaño usando formatos incluidos o dimensiones personalizadas; hay tamaños para tiendas de apps, redes sociales y web.
- Elige el formato de salida: automático, JPG, PNG, WebP o AVIF.
- Ajusta la calidad, el patrón de nombres y la eliminación de metadatos.
- Elige el punto de enfoque del recorte o usa las estrategias de atención/entropía de Sharp. Si no quieres recortar, puedes mostrar la imagen completa sobre un fondo desenfocado.
- Elimina fondos con el modelo local de IA incluido en la aplicación.

### GIF

- Optimiza GIF existentes con ajustes de colores, tramado, repetición y nivel de compresión.
- Crea un GIF animado a partir de dos o más imágenes; configura los fotogramas por segundo, el ancho y la repetición.
- Extrae los fotogramas de un GIF como PNG o JPG.

### Conversión de video

- Convierte el video completo a MP4, WebM o GIF.
- Elige el encuadre de destino: proporción original, vertical 9:16 para TikTok/Reels/Shorts, publicación vertical o cuadrada de Instagram, u horizontal para YouTube.
- Para un encuadre de destino, llena el cuadro recortando los bordes o conserva el video completo con barras negras.
- Ajusta la tasa de bits, los fotogramas por segundo, la escala de salida y si quieres conservar el audio original.

### Fotogramas y transcripción de video

- Abre y reproduce un video en la aplicación. Guarda un fotograma cada cierto intervalo como JPG o PNG. Cada ejecución permite hasta 300 fotogramas.
- Transcribe el audio localmente con `whisper-cli` de whisper.cpp. Puedes elegir un modelo existente o descargar desde la aplicación el modelo opcional `ggml-small.bin` (aprox. 466 MiB / 488 MB).
- Recorre las líneas de la transcripción con marcas de tiempo mientras se reproduce el video; selecciona una línea o un fotograma para ir a ese instante.
- Copia la transcripción, guárdala como TXT o expórtala como subtítulos SRT.

El video se procesa en este equipo y no se sube para transcribirlo. La descarga opcional del modelo Whisper requiere internet. **La transcripción reconoce voz; la aplicación todavía no detecta texto que aparezca dentro de los fotogramas (OCR).**

### Audio

- Convierte entre MP3, AAC, WAV, OGG y M4A.
- Elige la tasa de bits y salida mono/estéreo; también puedes nivelar el volumen.

### Archivos cifrados (SecurePack)

- Crea un archivo `.ipz` protegido con contraseña a partir de una carpeta, o descifra y extrae un archivo existente.
- Conserva la estructura de carpetas y permite elegir los ajustes de compresión de imágenes y video.
- Usa cifrado AES-256-GCM. Guarda la contraseña: sin ella no se pueden recuperar los archivos.

### Texto Base64 y archivos multimedia

- Pega varios valores Base64, uno por línea, o carga archivos de texto con un valor cada uno. Se aceptan Base64 sin formato y URL de datos.
- Si un `.txt` contiene bytes reales de imagen o video, la aplicación detecta el tipo de medio y lo convierte a Base64 antes de mostrar la vista previa; no depende de la extensión del archivo.
- Detecta imágenes PNG, JPG/JPEG, WebP, AVIF y GIF, además de videos MP4, MOV, M4V, WebM, MKV y AVI.
- Revisa la vista previa, guarda un elemento o exporta el lote decodificado conservando el formato detectado.
- En sentido inverso, selecciona imágenes o videos y exporta un `.txt` por archivo con Base64 sin encabezado o con una URL `data:`. Sirve para el flujo de texto Base64 de APIs y otras herramientas.
- La codificación y decodificación se hacen localmente. Cada archivo puede pesar hasta 50 MiB; el lote admite hasta 50 archivos y 90 MiB en total.

### Interfaz

- Interfaz en español e inglés. El idioma inicial se basa en el sistema operativo y se puede cambiar desde la barra superior.
- Arrastra archivos compatibles al módulo actual o selecciónalos con el explorador de archivos.
- En los editores de recorte de imagen y video, arrastra la vista previa para cambiar el encuadre; los controles horizontal y vertical permiten ajustarlo con el teclado.
- El panel de controles se puede ajustar con el ratón o el teclado.

## Formatos de entrada compatibles

| Herramienta | Formatos de entrada |
| --- | --- |
| Imágenes | PNG, JPG/JPEG, WebP, AVIF |
| GIF | GIF; para crear GIF también se aceptan imágenes PNG, JPG/JPEG y WebP |
| Conversión de video | MP4, WebM, MOV, MKV |
| Fotogramas y transcripción | MP4, WebM, MOV, MKV, M4V |
| Audio | MP3, AAC, WAV, OGG, M4A |
| Texto Base64 y archivos multimedia | Imágenes PNG/JPG/WebP/AVIF/GIF y videos MP4/MOV/M4V/WebM/MKV/AVI; texto Base64, URL de datos o medios binarios con extensión de texto |
| SecurePack | Una carpeta para archivar o un `.ipz` para extraer |

## Flujo de uso habitual

1. Elige una herramienta en la navegación superior.
2. Añade archivos arrastrándolos al espacio de trabajo o con **Elegir archivos**. SecurePack recibe una carpeta o un archivo `.ipz`.
3. Elige la carpeta de salida y configura las opciones. El tamaño de plataforma en conversión de video define las proporciones y dimensiones; el ajuste de recorte/contenido define cómo se adapta el video a ese encuadre.
4. Revisa las opciones y pulsa **Exportar**. Para extraer fotogramas o transcribir, usa los botones específicos del panel de controles.
5. En Base64, puedes decodificar el texto pegado/cargado para recuperar el medio, o seleccionar imágenes/videos para exportar archivos `.txt` con Base64.

## Desarrollo

Requisitos: Node.js/npm y las dependencias incluidas en `package-lock.json`.

```bash
npm ci
npm run typecheck
npm run dev
```

`npm run typecheck` revisa el código del renderer/compartido y los procesos principales/preload sin generar archivos. **Todavía no hay una suite automatizada de pruebas unitarias o de extremo a extremo.** Usa la lista manual de abajo para revisar una versión de desarrollo.

### Arquitectura

- `src/main/` contiene el proceso principal de Electron, los manejadores IPC, el acceso a archivos y el procesamiento de medios.
- `src/preload/` expone una API limitada al renderer mediante la frontera preload de Electron.
- `src/renderer/` contiene la interfaz React, el estado de las funciones y las interacciones.
- `src/shared/` contiene tipos, ajustes preestablecidos y utilidades compartidas.
- `site/` contiene la landing page estática bilingüe.

El acceso al sistema de archivos y el procesamiento pesado deben permanecer en el proceso principal. Las funciones del renderer deben usar la API preload en lugar de acceder directamente a Node.js o al sistema de archivos.

## Lista de pruebas manuales

- [ ] Cambia entre inglés y español; comprueba que la opción se conserve al reiniciar.
- [ ] Añade, cambia el tamaño y exporta una imagen; prueba un tamaño personalizado, un punto de enfoque y la eliminación de fondo.
- [ ] Crea un GIF con imágenes de distintos formatos, optimiza un GIF y extrae sus fotogramas.
- [ ] Convierte un video con proporción original y formatos para redes; compara recortar/mostrar completo, arrastra la vista previa para ajustar el recorte y prueba MP4, WebM y GIF.
- [ ] Extrae fotogramas con un intervalo, reproduce el video y salta a un instante eligiendo un fotograma.
- [ ] Configura whisper.cpp y un modelo; transcribe voz, salta desde una línea, copia el texto y guarda TXT/SRT.
- [ ] Convierte audio a otros formatos y canales; prueba la nivelación de volumen.
- [ ] Crea y extrae un archivo SecurePack; confirma que se rechace una contraseña incorrecta.
- [ ] En Base64, carga texto Base64 y archivos `.txt` que contengan bytes reales de imagen o video; prueba también codificar medios a texto. No añadas muestras privadas al repositorio.
- [ ] Navega los módulos con el teclado, cambia el ancho del panel y revisa el foco visible y los nombres accesibles.

## Limitaciones actuales

- El recorte de video se puede mover arrastrando la vista previa cuando se elige un formato de destino y **Llenar el cuadro**. La aplicación todavía no permite marcar un inicio y un fin para exportar solo un segmento; exporta el video completo.
- La herramienta de transcripción no detecta texto dentro de las imágenes del video (OCR).
- La transcripción requiere un ejecutable compatible de `whisper-cli` y un modelo local. No se incluyen en el instalador.
- Aún no hay pruebas automatizadas de comportamiento configuradas.

## Build y plataformas compatibles

Para crear artefactos de distribución, usa el script del proyecto en lugar de ejecutar Electron Builder directamente:

```bash
./build_release.sh --help
./build_release.sh --mac-arm64
```

El script de distribución actualmente apunta a macOS arm64. Empaqueta un runtime local de FFmpeg/FFprobe y no cambia la versión de la aplicación ni elimina artefactos anteriores. ZIP es el formato predeterminado; `--format dmg` es opcional y puede requerir el helper de DMG de Electron Builder. Durante la revisión de 1.1.0 se generó un ZIP macOS arm64 y se verificó su checksum.

El script de distribución actual solo admite macOS arm64. `package.json` declara targets de Windows x64 y Linux x64, pero aún no están listos para distribuir: este checkout no incluye runtimes FFmpeg/FFprobe preparados para Windows o Linux ni scripts para prepararlos. Compila esos targets en runners nativos para que Sharp y otras dependencias nativas coincidan con el sistema objetivo. macOS Intel y las builds universales no están configuradas.

Para firmar macOS con una identidad Developer ID Application disponible en el llavero:

```bash
./build_release.sh --mac-arm64 --signed --identity "Nombre Apellido (TEAM_ID)"
```

Firmar no equivale a notarizar. Para distribuir una aplicación firmada sin la advertencia habitual de Gatekeeper, aún hay que completar el proceso de notarización de Apple. Windows y Linux requieren revisar sus propios paquetes y binarios multimedia.

### Preparación para publicar

El repositorio todavía no tiene una versión pública de instalador validada. Antes de publicar una descarga:

- Completa la lista de pruebas manuales anterior en el sistema operativo objetivo.
- El código propio del proyecto usa AGPL-3.0-only. Las dependencias incluidas conservan sus licencias; completa las obligaciones sobre sus fuentes y avisos antes de distribuir binarios.
- Revisa y cumple las obligaciones de fuentes, atribución y redistribución de FFmpeg y otros componentes incluidos. Consulta [LICENSING_REVIEW.md](LICENSING_REVIEW.md) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Firma y notariza las builds de macOS; luego verifica el artefacto final y su checksum SHA-256.
- Para Windows y Linux, prepara y valida sus runtimes multimedia y flujos de empaquetado antes de anunciar compatibilidad.

Para distribuir mediante GitHub, publica el código fuente en el repositorio y adjunta paquetes probados por plataforma junto con sus checksums SHA-256 a un GitHub Release con versión. No subas instaladores generados ni muestras privadas al branch de código.

## Privacidad y licencias

- La conversión de archivos y la eliminación de fondos se ejecutan localmente. El modelo de eliminación de fondo viene incluido en la aplicación de escritorio.
- La transcripción usa un ejecutable y modelo local de whisper.cpp. La descarga del modelo es opcional; cuando se solicita, se obtiene desde Hugging Face.
- El script crea un runtime de FFmpeg redistribuible sin `--enable-nonfree`. Antes de distribuirlo hay que revisar las obligaciones sobre binarios y código fuente.
- El código propio del proyecto usa [AGPL-3.0-only](LICENSE). Los componentes incluidos conservan sus propias licencias. Consulta [LICENSING_REVIEW.md](LICENSING_REVIEW.md) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Documentación del proyecto

- [Landing page: fuente y vista local](site/README.md)
- [Revisión de licencias y distribución](LICENSING_REVIEW.md)
- [Avisos de terceros](THIRD_PARTY_NOTICES.md)
