# Architecture

This module is intentionally client-only.

## Flow

1. Foundry loads `scripts/main.mjs` as an ES module.
2. The module registers client settings and the `F9` keybinding during `init`.
3. On `ready`, it mounts a floating microphone button and watches the chat UI for a chat input.
4. Pressing the button starts the selected provider.
5. Final transcript text is inserted into the Foundry chat textarea at the current cursor position.
6. Optional auto-submit uses the public `ui.chat.processMessage` API when available.

## Providers

`Browser Web Speech API` is the default provider. It uses:

```js
window.SpeechRecognition || window.webkitSpeechRecognition
```

`External HTTP server` records microphone audio with `MediaRecorder`, then posts it as `multipart/form-data` to a configured endpoint. The endpoint can be backed by Whisper, a cloud STT service, or any local transcription process.

## Foundry Compatibility Strategy

Foundry v12, v13, and v14 move chat UI in different ways. The module therefore avoids depending on a single DOM location.

It combines:

- `renderChatInput`
- `renderChatLog`
- `renderChatPopout`
- a small `MutationObserver`
- defensive textarea selectors

Text insertion uses the standard textarea API and dispatches an `input` event so other chat modules can react.
