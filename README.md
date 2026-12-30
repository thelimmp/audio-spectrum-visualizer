# Visualizador de Espectro de Audio (Web Audio API + Canvas FFT)

[![CI](https://github.com/thelimmp/audio-spectrum-visualizer/actions/workflows/ci.yml/badge.svg)](https://github.com/thelimmp/audio-spectrum-visualizer/actions/workflows/ci.yml)
[![Demo en vivo](https://img.shields.io/badge/Demo%20en%20vivo-GitHub%20Pages-0EA5E9?style=flat-square&logo=githubpages&logoColor=white)](https://thelimmp.github.io/audio-spectrum-visualizer/)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Canvas](https://img.shields.io/badge/HTML5%20Canvas-HiDPI%2060%20FPS-E34F26?style=flat-square&logo=html5&logoColor=white)
![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-10B981?style=flat-square)

Visualizador interactivo de **espectro de audio en tiempo real** sin dependencias externas, construido con **HTML5 Canvas (HiDPI 60 FPS)**, **Web Audio API (FFT)** y **ES Modules**. Incluye 4 modos gráficos, 4 paletas, archivos locales, micrófono en vivo, sintetizador demo offline y telemetría DSP.

> **🎧 Pruébalo en el navegador:** [thelimmp.github.io/audio-spectrum-visualizer](https://thelimmp.github.io/audio-spectrum-visualizer/)

## Características principales

- **4 visualizadores en tiempo real:** `Barras` (con *peak-hold* descendente), `Onda` (osciloscopio), `Círculo` (espectro radial reactivo a bajos) y `Espejo` (barras simétricas).
- **4 paletas de color:** `Arcoíris`, `Cyberpunk`, `Océano` y `Fuego`.
- **Resolución FFT configurable:** `256`, `512`, `1024` o `2048` puntos.
- **3 fuentes de audio:**
  1. **iTunes Search API** (sin API key) con portadas en alta resolución (`300x300`) y pistas relacionadas.
  2. **Archivos locales** (`drag & drop` o selector: `MP3`, `WAV`, `OGG`, `M4A`, `FLAC`).
  3. **Micrófono en vivo** (protegido contra acople/retroalimentación) y **Demo Synth offline** (120 BPM).
- **Telemetría DSP en vivo:** contador FPS, pico en dB, frecuencia dominante (Hz) y barras de energía *Graves / Medios / Agudos*.
- **Controles completos:** barra de progreso interactiva, volumen persistido en `localStorage`, velocidad (`0.75x – 1.5x`), silencio y pantalla completa.

## Atajos de teclado

| Tecla | Acción |
| :---: | :--- |
| `Espacio` | Reproducir / Pausar |
| `←` / `→` | Pista anterior / siguiente |
| `Shift + ←` | Reiniciar pista |
| `↑` / `↓` | Volumen ±5 % |
| `M` | Silenciar / Activar sonido |
| `V` | Cambiar modo visualizador |
| `F` | Pantalla completa |

## Inicio rápido

Como usa ES Modules nativos, solo necesitas servir la carpeta por HTTP (sin paso de compilación):

```bash
git clone https://github.com/thelimmp/audio-spectrum-visualizer.git
cd audio-spectrum-visualizer
python -m http.server 8080
```

Abre `http://localhost:8080` en tu navegador.

## Pruebas y CI

```bash
npm run check
npm test
```

Usa `node:test` + `node:assert/strict` (cero dependencias) para verificar **11 pruebas** de utilidades DSP (`formatTime`, `computeSeekTime`, `computeFrequencyMetrics`, `getPaletteColor`, `dedupeTracks`, `upgradeArtworkUrl`) e integridad modular. GitHub Actions valida los tests y despliega automáticamente en **GitHub Pages**.

## Estructura del proyecto

```text
audio-spectrum-visualizer/
├── .github/workflows/      # CI de pruebas + despliegue automático GitHub Pages
├── index.html              # Interfaz principal
├── css/                    # Estilos modernos
├── js/                     # AudioEngine, visualizadores Canvas HiDPI y utilidades DSP
├── tests/                  # 11 pruebas unitarias (node:test)
├── package.json
├── LICENSE
└── README.md
```

## Autor y Licencia

Desarrollado por **Andersson C.** ([@thelimmp](https://github.com/thelimmp)).  
Distribuido bajo la licencia [MIT](LICENSE).
