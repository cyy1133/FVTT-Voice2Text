const MODULE_ID = "speech-to-text-fvtt";

const SETTINGS = {
  provider: "provider",
  language: "language",
  continuous: "continuous",
  interimResults: "interimResults",
  appendSpace: "appendSpace",
  submitOnStop: "submitOnStop",
  showFloatingButton: "showFloatingButton",
  showChatButton: "showChatButton",
  externalEndpoint: "externalEndpoint",
  externalFieldName: "externalFieldName",
  externalMimeType: "externalMimeType"
};

const PROVIDERS = {
  browser: "browser",
  externalHttp: "external-http"
};

const CHAT_INPUT_SELECTORS = [
  'textarea[name="chat-message"]',
  'textarea[name="message"]',
  "#chat-message",
  "form#chat-form textarea",
  "#chat-form textarea",
  '[data-application-part="input"] textarea',
  ".chat-input textarea",
  "#chat textarea",
  "#chat-notifications textarea"
];

const state = {
  active: false,
  provider: null,
  stopRequested: false,
  insertedThisSession: false,
  status: "idle",
  recognition: null,
  mediaRecorder: null,
  mediaStream: null,
  mediaChunks: [],
  mediaMimeType: "",
  chatInput: null,
  observer: null,
  restartTimer: null
};

Hooks.once("init", () => {
  registerSettings();
  registerKeybindings();
});

Hooks.once("ready", () => {
  exposeApi();
  mountFloatingControl();
  installChatHooks();
  installDomObserver();
  installFocusTracking();
  refreshChatIntegration();
});

function registerSettings() {
  game.settings.register(MODULE_ID, SETTINGS.provider, {
    name: localize("Settings.Provider.Name"),
    hint: localize("Settings.Provider.Hint"),
    scope: "client",
    config: true,
    type: String,
    choices: {
      [PROVIDERS.browser]: localize("Settings.Provider.Browser"),
      [PROVIDERS.externalHttp]: localize("Settings.Provider.ExternalHttp")
    },
    default: PROVIDERS.browser
  });

  game.settings.register(MODULE_ID, SETTINGS.language, {
    name: localize("Settings.Language.Name"),
    hint: localize("Settings.Language.Hint"),
    scope: "client",
    config: true,
    type: String,
    default: "ko-KR"
  });

  game.settings.register(MODULE_ID, SETTINGS.continuous, {
    name: localize("Settings.Continuous.Name"),
    hint: localize("Settings.Continuous.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.interimResults, {
    name: localize("Settings.InterimResults.Name"),
    hint: localize("Settings.InterimResults.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.appendSpace, {
    name: localize("Settings.AppendSpace.Name"),
    hint: localize("Settings.AppendSpace.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.submitOnStop, {
    name: localize("Settings.SubmitOnStop.Name"),
    hint: localize("Settings.SubmitOnStop.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, SETTINGS.showFloatingButton, {
    name: localize("Settings.ShowFloatingButton.Name"),
    hint: localize("Settings.ShowFloatingButton.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => mountFloatingControl()
  });

  game.settings.register(MODULE_ID, SETTINGS.showChatButton, {
    name: localize("Settings.ShowChatButton.Name"),
    hint: localize("Settings.ShowChatButton.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => refreshChatIntegration()
  });

  game.settings.register(MODULE_ID, SETTINGS.externalEndpoint, {
    name: localize("Settings.ExternalEndpoint.Name"),
    hint: localize("Settings.ExternalEndpoint.Hint"),
    scope: "client",
    config: true,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, SETTINGS.externalFieldName, {
    name: localize("Settings.ExternalFieldName.Name"),
    hint: localize("Settings.ExternalFieldName.Hint"),
    scope: "client",
    config: true,
    type: String,
    default: "audio"
  });

  game.settings.register(MODULE_ID, SETTINGS.externalMimeType, {
    name: localize("Settings.ExternalMimeType.Name"),
    hint: localize("Settings.ExternalMimeType.Hint"),
    scope: "client",
    config: true,
    type: String,
    default: "audio/webm"
  });
}

function registerKeybindings() {
  if (!game.keybindings?.register) return;

  game.keybindings.register(MODULE_ID, "toggleDictation", {
    name: localize("Keybindings.Toggle.Name"),
    hint: localize("Keybindings.Toggle.Hint"),
    editable: [
      {
        key: "F9"
      }
    ],
    onDown: () => {
      toggleDictation();
      return true;
    },
    precedence: CONST.KEYBINDING_PRECEDENCE?.NORMAL
  });
}

function exposeApi() {
  const module = game.modules.get(MODULE_ID);
  if (!module) return;

  module.api = {
    start: startDictation,
    stop: stopDictation,
    toggle: toggleDictation,
    insertText,
    findChatInput
  };
}

function installChatHooks() {
  Hooks.on("renderChatInput", (_app, elements) => refreshChatIntegration(elements));
  Hooks.on("renderChatLog", (_app, html) => refreshChatIntegration(html));
  Hooks.on("renderChatPopout", (_app, html) => refreshChatIntegration(html));
}

function installDomObserver() {
  if (state.observer) state.observer.disconnect();

  state.observer = new MutationObserver((mutations) => {
    const onlyOwnUiChanged = mutations.every((mutation) => {
      const target = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      return target?.closest?.("#stt-fvtt-floating, .stt-fvtt-inline");
    });

    if (onlyOwnUiChanged) return;

    window.clearTimeout(state.refreshTimer);
    state.refreshTimer = window.setTimeout(refreshChatIntegration, 100);
  });

  state.observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

function installFocusTracking() {
  document.addEventListener(
    "focusin",
    (event) => {
      if (isLikelyChatInput(event.target)) {
        state.chatInput = event.target;
      }
    },
    true
  );
}

function mountFloatingControl() {
  const existing = document.getElementById("stt-fvtt-floating");
  const shouldShow = getSetting(SETTINGS.showFloatingButton);

  if (!shouldShow) {
    existing?.remove();
    return;
  }

  if (existing) {
    syncControls();
    return;
  }

  const container = document.createElement("div");
  container.id = "stt-fvtt-floating";
  container.className = "stt-fvtt-floating";

  const button = createControlButton("floating");
  const status = document.createElement("div");
  status.className = "stt-fvtt-status";
  status.setAttribute("aria-live", "polite");
  status.innerHTML = `
    <span class="stt-fvtt-status-text">${escapeHtml(localize("Status.Idle"))}</span>
    <span class="stt-fvtt-preview"></span>
  `;

  container.append(button, status);
  document.body.append(container);
  setStatus(state.status);
}

function refreshChatIntegration(rootLike = document) {
  if (!getSetting(SETTINGS.showChatButton)) {
    document.querySelectorAll(".stt-fvtt-inline").forEach((button) => button.remove());
    return;
  }

  const root = normalizeRoot(rootLike) ?? document;
  const input = findChatInput(root) ?? findChatInput(document);
  if (!input) return;

  state.chatInput = input;
  mountInlineControl(input);
  syncControls();
}

function mountInlineControl(input) {
  const form = input.closest("form") ?? input.parentElement;
  if (!form || form.querySelector(".stt-fvtt-inline")) return;

  const button = createControlButton("inline");
  button.classList.add("stt-fvtt-inline");

  if (input.nextElementSibling) {
    input.insertAdjacentElement("afterend", button);
  } else {
    form.append(button);
  }
}

function createControlButton(kind) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `stt-fvtt-control stt-fvtt-${kind}`;
  button.dataset.sttFvttControl = kind;
  button.title = localize("Buttons.Toggle");
  button.setAttribute("aria-label", localize("Buttons.Toggle"));
  button.innerHTML = '<i class="fas fa-microphone" aria-hidden="true"></i>';
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleDictation();
  });
  return button;
}

async function toggleDictation() {
  if (state.active) return stopDictation();
  return startDictation();
}

async function startDictation() {
  if (state.active) return;

  state.provider = getSetting(SETTINGS.provider);
  state.stopRequested = false;
  state.insertedThisSession = false;
  clearRestartTimer();

  if (state.provider === PROVIDERS.externalHttp) {
    return startExternalRecording();
  }

  return startBrowserRecognition();
}

async function stopDictation() {
  if (!state.active && !state.recognition && !state.mediaRecorder) return;

  state.stopRequested = true;
  clearRestartTimer();

  if (state.provider === PROVIDERS.externalHttp) {
    return stopExternalRecording();
  }

  return stopBrowserRecognition();
}

function startBrowserRecognition() {
  const Recognition = getSpeechRecognitionConstructor();
  if (!Recognition) {
    notify("warn", "Notifications.BrowserUnsupported");
    setStatus("idle");
    return;
  }

  const recognition = new Recognition();
  state.recognition = recognition;
  state.active = true;

  recognition.lang = getSetting(SETTINGS.language) || navigator.language || "en-US";
  recognition.continuous = getSetting(SETTINGS.continuous);
  recognition.interimResults = getSetting(SETTINGS.interimResults);
  recognition.maxAlternatives = 1;

  recognition.onstart = () => setStatus("listening");
  recognition.onresult = handleBrowserResult;
  recognition.onerror = handleBrowserError;
  recognition.onend = handleBrowserEnd;

  setStatus("starting");
  safeStartRecognition(recognition);
}

function safeStartRecognition(recognition) {
  try {
    recognition.start();
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to start recognition`, error);
    state.active = false;
    state.recognition = null;
    setStatus("idle");
    notify("error", "Notifications.StartFailed");
  }
}

function stopBrowserRecognition() {
  const recognition = state.recognition;
  if (!recognition) {
    finishSession();
    return;
  }

  setStatus("stopping");

  try {
    recognition.stop();
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to stop recognition cleanly`, error);
    try {
      recognition.abort();
    } catch (abortError) {
      console.warn(`${MODULE_ID} | Failed to abort recognition`, abortError);
    }
    finishSession();
  }
}

function handleBrowserResult(event) {
  let finalText = "";
  let interimText = "";

  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    const transcript = result?.[0]?.transcript?.replace(/\s+/g, " ").trim();
    if (!transcript) continue;

    if (result.isFinal) {
      finalText = joinSegments(finalText, transcript);
    } else {
      interimText = joinSegments(interimText, transcript);
    }
  }

  if (interimText) setPreview(interimText);

  if (finalText) {
    insertText(formatForInsertion(finalText));
    state.insertedThisSession = true;
    setPreview("");
  }
}

function handleBrowserError(event) {
  const code = event?.error ?? "unknown";
  const fatalErrors = new Set(["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"]);

  console.warn(`${MODULE_ID} | Speech recognition error: ${code}`, event);

  if (code === "no-speech" && !state.stopRequested) {
    setStatus("listening");
    return;
  }

  notify(fatalErrors.has(code) ? "error" : "warn", "Notifications.RecognitionError", { code });

  if (fatalErrors.has(code)) {
    state.stopRequested = true;
  }
}

function handleBrowserEnd() {
  if (state.active && !state.stopRequested && getSetting(SETTINGS.continuous)) {
    setStatus("listening");
    clearRestartTimer();
    state.restartTimer = window.setTimeout(() => {
      if (state.active && state.recognition && !state.stopRequested) {
        safeStartRecognition(state.recognition);
      }
    }, 250);
    return;
  }

  finishSession();
}

async function startExternalRecording() {
  const endpoint = getSetting(SETTINGS.externalEndpoint)?.trim();
  if (!endpoint) {
    notify("warn", "Notifications.ExternalEndpointMissing");
    setStatus("idle");
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    notify("error", "Notifications.MediaRecorderUnsupported");
    setStatus("idle");
    return;
  }

  try {
    state.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = chooseSupportedMimeType(getSetting(SETTINGS.externalMimeType));
    state.mediaMimeType = mimeType;
    state.mediaChunks = [];

    const options = mimeType ? { mimeType } : undefined;
    const recorder = new MediaRecorder(state.mediaStream, options);
    state.mediaRecorder = recorder;
    state.active = true;

    recorder.ondataavailable = (event) => {
      if (event.data?.size) state.mediaChunks.push(event.data);
    };
    recorder.onerror = (event) => {
      console.warn(`${MODULE_ID} | MediaRecorder error`, event);
      notify("error", "Notifications.RecordingError");
    };
    recorder.onstop = () => finalizeExternalRecording();

    recorder.start();
    setStatus("recording");
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to start external recording`, error);
    cleanupMedia();
    state.active = false;
    notify("error", "Notifications.MicrophoneDenied");
    setStatus("idle");
  }
}

function stopExternalRecording() {
  const recorder = state.mediaRecorder;
  if (!recorder || recorder.state === "inactive") {
    finalizeExternalRecording();
    return;
  }

  setStatus("transcribing");
  recorder.stop();
}

async function finalizeExternalRecording() {
  const endpoint = getSetting(SETTINGS.externalEndpoint)?.trim();
  const fieldName = getSetting(SETTINGS.externalFieldName)?.trim() || "audio";
  const mimeType = state.mediaMimeType || state.mediaChunks[0]?.type || "audio/webm";
  const chunks = state.mediaChunks.slice();

  cleanupMedia();

  if (!chunks.length) {
    finishSession();
    notify("warn", "Notifications.NoAudioCaptured");
    return;
  }

  setStatus("transcribing");

  try {
    const blob = new Blob(chunks, { type: mimeType });
    const formData = new FormData();
    formData.append(fieldName, blob, `dictation.${extensionForMimeType(mimeType)}`);
    formData.append("language", getSetting(SETTINGS.language) || "");

    const response = await fetch(endpoint, {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const text = await readTranscriptResponse(response);
    if (!text) {
      notify("warn", "Notifications.EmptyTranscript");
    } else {
      insertText(formatForInsertion(text));
      state.insertedThisSession = true;
    }
  } catch (error) {
    console.warn(`${MODULE_ID} | External transcription failed`, error);
    notify("error", "Notifications.ExternalFailed");
  } finally {
    finishSession();
  }
}

function cleanupMedia() {
  state.mediaRecorder = null;
  state.mediaChunks = [];
  state.mediaMimeType = "";

  if (state.mediaStream) {
    for (const track of state.mediaStream.getTracks()) {
      track.stop();
    }
  }

  state.mediaStream = null;
}

function finishSession() {
  const shouldSubmit = state.insertedThisSession && getSetting(SETTINGS.submitOnStop);

  state.active = false;
  state.stopRequested = false;
  state.recognition = null;
  state.provider = null;
  clearRestartTimer();
  setPreview("");
  setStatus("idle");

  if (shouldSubmit) {
    submitChatInput();
  }
}

function insertText(text) {
  if (!text) return false;

  const input = findChatInput();
  if (!input) {
    notify("warn", "Notifications.ChatInputMissing");
    return false;
  }

  input.focus();

  const start = Number.isInteger(input.selectionStart) ? input.selectionStart : input.value.length;
  const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : input.value.length;

  if (typeof input.setRangeText === "function") {
    input.setRangeText(text, start, end, "end");
  } else {
    input.value = `${input.value.slice(0, start)}${text}${input.value.slice(end)}`;
    input.selectionStart = input.selectionEnd = start + text.length;
  }

  dispatchInputEvent(input, text);
  state.chatInput = input;
  return true;
}

async function submitChatInput() {
  const input = findChatInput();
  const message = input?.value?.trim();
  if (!input || !message) return;

  try {
    if (ui.chat?.processMessage) {
      await ui.chat.processMessage(message);
      input.value = "";
      dispatchInputEvent(input, "");
      return;
    }
  } catch (error) {
    console.warn(`${MODULE_ID} | Failed to submit through ChatLog.processMessage`, error);
  }

  const keydown = new KeyboardEvent("keydown", {
    key: "Enter",
    code: "Enter",
    bubbles: true,
    cancelable: true
  });
  input.dispatchEvent(keydown);
}

function findChatInput(rootLike = document) {
  if (isConnectedChatInput(state.chatInput)) return state.chatInput;

  const root = normalizeRoot(rootLike) ?? document;
  const scoped = queryChatInput(root);
  if (scoped) return scoped;

  const globalInput = queryChatInput(document);
  if (globalInput) return globalInput;

  return null;
}

function queryChatInput(root) {
  for (const selector of CHAT_INPUT_SELECTORS) {
    const input = root.querySelector?.(selector);
    if (isLikelyChatInput(input)) return input;
  }
  return null;
}

function isConnectedChatInput(input) {
  return isLikelyChatInput(input) && input.isConnected;
}

function isLikelyChatInput(input) {
  if (!(input instanceof HTMLTextAreaElement)) return false;
  if (input.disabled || input.readOnly) return false;

  const form = input.closest("form");
  const idName = `${input.id ?? ""} ${input.name ?? ""} ${form?.id ?? ""}`.toLowerCase();
  const chatAncestor = input.closest("#chat, #chat-form, #chat-notifications, .chat-sidebar, .chat-input, [data-application-part='input']");

  return Boolean(chatAncestor || idName.includes("chat"));
}

function normalizeRoot(value) {
  if (!value) return null;
  if (value instanceof Document || value instanceof HTMLElement) return value;
  if (value instanceof NodeList || Array.isArray(value)) {
    return [...value].find((entry) => entry instanceof HTMLElement) ?? null;
  }
  if (value.jquery && value[0] instanceof HTMLElement) return value[0];
  if (value.element instanceof HTMLElement) return value.element;
  return null;
}

function formatForInsertion(text) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (!getSetting(SETTINGS.appendSpace)) return normalized;

  const input = findChatInput();
  const cursor = Number.isInteger(input?.selectionStart) ? input.selectionStart : input?.value?.length ?? 0;
  const prior = input?.value?.slice(0, cursor) ?? "";
  const next = input?.value?.slice(cursor) ?? "";
  const needsLeadingSpace = Boolean(prior && !/\s$/.test(prior) && !/^[,.;:!?)]/.test(normalized));
  const needsTrailingSpace = Boolean(!next && !/\s$/.test(normalized));

  return `${needsLeadingSpace ? " " : ""}${normalized}${needsTrailingSpace ? " " : ""}`;
}

function dispatchInputEvent(input, text) {
  const EventCtor = window.InputEvent ?? Event;
  const event = new EventCtor("input", {
    bubbles: true,
    cancelable: true,
    inputType: "insertText",
    data: text
  });
  input.dispatchEvent(event);
}

function getSpeechRecognitionConstructor() {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function chooseSupportedMimeType(preferred) {
  const candidates = [
    preferred,
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg",
    "audio/mp4"
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (!window.MediaRecorder?.isTypeSupported || MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  return "";
}

function extensionForMimeType(mimeType) {
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("wav")) return "wav";
  return "webm";
}

async function readTranscriptResponse(response) {
  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const data = await response.json();
    return String(data.text ?? data.transcript ?? data.result ?? "").trim();
  }

  return (await response.text()).trim();
}

function setStatus(status) {
  state.status = status;
  const text = localize(`Status.${capitalize(status)}`);

  document.querySelectorAll(".stt-fvtt-status-text").forEach((element) => {
    element.textContent = text;
  });

  document.querySelectorAll(".stt-fvtt-floating").forEach((element) => {
    element.dataset.status = status;
  });

  syncControls();
}

function setPreview(text) {
  document.querySelectorAll(".stt-fvtt-preview").forEach((element) => {
    element.textContent = text;
    element.hidden = !text;
  });
}

function syncControls() {
  document.querySelectorAll("[data-stt-fvtt-control]").forEach((button) => {
    button.classList.toggle("active", state.active);
    button.setAttribute("aria-pressed", state.active ? "true" : "false");
    button.title = state.active ? localize("Buttons.Stop") : localize("Buttons.Toggle");
    button.setAttribute("aria-label", button.title);
  });
}

function clearRestartTimer() {
  if (state.restartTimer) {
    window.clearTimeout(state.restartTimer);
    state.restartTimer = null;
  }
}

function getSetting(key) {
  return game.settings.get(MODULE_ID, key);
}

function localize(key, data = {}) {
  const fullKey = `${MODULE_ID}.${key}`;
  const template = game.i18n?.localize(fullKey) ?? fullKey;
  return Object.entries(data).reduce((value, [token, replacement]) => {
    return value.replaceAll(`{${token}}`, replacement);
  }, template);
}

function notify(level, key, data = {}) {
  const message = localize(key, data);
  ui.notifications?.[level]?.(message);
}

function joinSegments(left, right) {
  if (!left) return right;
  if (!right) return left;
  return `${left} ${right}`;
}

function capitalize(value) {
  return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}
