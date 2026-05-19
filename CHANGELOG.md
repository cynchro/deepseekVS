# Changelog

## [0.2.0] - 2026-05-19

### Added
- Chat panel en el sidebar (Activity Bar) con conversación directa con DeepSeek
- Soporte de Markdown en respuestas: bloques de código, listas, encabezados, negrita/cursiva
- Botón "Copiar" en bloques de código
- Selector de modelo en el chat (`deepseek-chat` / `deepseek-reasoner`)
- Streaming de respuestas token a token con cursor animado
- Botón de cancelar stream (◼) mientras DeepSeek responde
- Comando `deep.askSelection`: manda el código seleccionado directamente al chat
- Ícono propio en el Activity Bar

### Changed
- Arquitectura del panel: JS del webview movido a archivo externo (`media/chat.js`) para compatibilidad con el pipeline de VS Code

## [0.1.0] - 2026-05-18

### Added
- Integración inicial de los comandos del CLI (`build`, `ask`, `update`, `fix`, `balance`, `history`, `show`, `doctor`, `serve`, `repl`, `upgrade`)
- Menú contextual en el explorador de archivos para `build` y `update`
- Status bar item
- Shortcuts `Ctrl+Shift+B` (build) y `Ctrl+Shift+A` (ask)
- Detección automática del ejecutable `deep` en PATH y `~/.local/bin`
- Configuración: `deepseek.deepPath`, `deepseek.defaultModel`, `deepseek.outputDir`
