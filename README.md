# DeepSeek CLI — extensión para VS Code y Cursor

Integra el comando `deep` directamente en el editor con un **chat panel** en el sidebar y comandos de terminal para generar, modificar y debuggear proyectos.

---

## Requisitos

Tener `deep` instalado y configurado con tu API key:

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/cynchro/deepseekCLI/main/install.sh)
deep config set-key
```

---

## Chat panel (sidebar)

Hacé click en el ícono de chat en el **Activity Bar** (barra lateral izquierda) para abrir el panel de conversación. Es un chat directo con DeepSeek, con historial de sesión y soporte de Markdown y bloques de código.

**Tip:** Seleccioná código en el editor y usá `Ctrl+Shift+P → DeepSeek: Ask about selection` para pegarlo automáticamente en el chat.

Los modelos disponibles en el selector del panel:
- `deepseek-chat` — respuestas rápidas, uso general
- `deepseek-reasoner` — razonamiento paso a paso, problemas complejos

---

## Comandos de terminal

Abrí la paleta con `Ctrl+Shift+P` y escribí **DeepSeek**.

| Comando | Descripción | Shortcut |
|---------|-------------|----------|
| **DeepSeek: Build** | Genera un proyecto en el workspace actual | `Ctrl+Shift+B` |
| **DeepSeek: Ask** | Pregunta puntual (responde en terminal) | `Ctrl+Shift+A` |
| **DeepSeek: Update** | Aplica un cambio al proyecto actual | — |
| **DeepSeek: Fix** | Corrige errores usando el contexto del proyecto | — |
| **DeepSeek: REPL** | Abre el modo interactivo de `deep` | — |
| **DeepSeek: Show** | Muestra el contexto y plan del proyecto actual | — |
| **DeepSeek: Balance** | Muestra el crédito disponible en tu cuenta | — |
| **DeepSeek: History** | Lista las experiencias acumuladas | — |
| **DeepSeek: Doctor** | Diagnóstico de la instalación | — |
| **DeepSeek: Serve** | Inicia el servidor PWA (acceso desde celular) | — |
| **DeepSeek: Configurar API Key** | Guarda o actualiza tu API key | — |
| **DeepSeek: Upgrade** | Actualiza el CLI a la última versión | — |

---

## Menú contextual

Click derecho sobre una **carpeta** en el explorador:

- **DeepSeek: Build** — genera el proyecto dentro de esa carpeta
- **DeepSeek: Update** — aplica cambios al proyecto en esa carpeta

Cuando tenés una carpeta abierta en el workspace, todos los comandos CLI operan sobre esa carpeta por defecto.

---

## Flujo típico

### Primera vez

```
Ctrl+Shift+P → DeepSeek: Configurar API Key
```

### Generar un proyecto nuevo

Abrís una carpeta vacía en VS Code, luego:

```
Ctrl+Shift+B  →  "una API REST en FastAPI con autenticación JWT"
```

El CLI genera el proyecto en esa carpeta y muestra el progreso en el terminal integrado.

### Modificar el proyecto

```
Ctrl+Shift+P → DeepSeek: Update  →  "agrega exportación a CSV"
```

### Debuggear un error

Copiás el stack trace, lo pegás en el chat panel o:

```
Ctrl+Shift+P → DeepSeek: Fix
```

El comando `fix` usa el contexto guardado del proyecto para entender qué rompió.

### Preguntar sobre código seleccionado

1. Seleccionás el código en el editor
2. `Ctrl+Shift+P → DeepSeek: Ask about selection`
3. El código aparece en el chat panel, listo para hacer la pregunta

---

## Configuración

`Ctrl+,` → buscar **DeepSeek**

| Setting | Default | Descripción |
|---------|---------|-------------|
| `deepseek.deepPath` | *(automático)* | Ruta al ejecutable `deep` si no está en PATH |
| `deepseek.defaultModel` | `deepseek-chat` | Modelo por defecto para comandos CLI |
| `deepseek.outputDir` | *(workspace)* | Carpeta de salida para `build` |

---

## Instalación manual (`.vsix`)

```
Ctrl+Shift+P → Extensions: Install from VSIX...
```

Seleccionás el archivo `deepseekcli-x.x.x.vsix`.
