# ⚡ StreamOverlay — Panel de Mods para TikTok Live

Sistema en tiempo real para que tus moderadores pongan elementos en tu stream.

## 🚀 Instalación

```bash
# 1. Instalar dependencias
cd streamoverlay
npm install

# 2. Iniciar servidor
npm start
```

## 📺 Uso

- **Panel de Mods:** `http://localhost:3000/panel`
  → Comparte esta URL con tus moderadores (en la misma red o con ngrok)

- **Lienzo (para TikTok Live Studio / OBS):**
  `http://localhost:3000/canvas`
  → Agrega esto como **Browser Source** en TikTok Live Studio con fondo transparente

## 🌐 Compartir con mods remotos (ngrok)

```bash
# Instalar ngrok: https://ngrok.com
ngrok http 3000
# Copia la URL que te da (ej: https://abc123.ngrok.io)
# Panel de mods: https://abc123.ngrok.io/panel
# Lienzo: https://abc123.ngrok.io/canvas
```

## ✨ Funciones

- ✏️ Texto con fuente, tamaño, color, negrita, cursiva, sombra, borde
- 🖼️ Imágenes (PNG, JPG, WEBP)
- 🎞️ GIFs animados
- 🎬 Videos (MP4, WEBM) con control de play/pausa, volumen, mute
- 🖱️ Arrastrar elementos por el lienzo en tiempo real
- ↔️ Redimensionar con handle en esquina
- ✂️ Recorte de imágenes/videos
- 🔵 Radio de borde (hacer circulares)
- 👁️ Ocultar/mostrar sin eliminar
- ↕️ Control de capas (frente/atrás)
- 🗑️ Eliminar individual o limpiar todo
- 🔄 Sincronización en tiempo real entre mods y lienzo

## 🎯 Configurar en TikTok Live Studio

1. Abre TikTok Live Studio
2. Ve a Escenas → Agrega fuente → Browser Source
3. URL: `http://localhost:3000/canvas`
4. Marca "Fondo transparente" o "Chroma key transparent"
5. Tamaño: 1080×1920 (o el de tu stream)
