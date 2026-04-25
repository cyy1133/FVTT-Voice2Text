# External HTTP STT Server Notes

The module can use an external speech-to-text server when browser speech recognition is unavailable or when you want a private/local STT stack.

Set the provider to `External HTTP server` and configure an endpoint URL such as:

```text
http://127.0.0.1:8765/transcribe
```

The endpoint receives:

- `POST multipart/form-data`
- Audio file field, default `audio`
- Language field, default module value such as `ko-KR`

It may return:

```json
{ "text": "recognized text" }
```

The keys `transcript` and `result` are also accepted. A plain `text/plain` response body is accepted too.

For browser access from Foundry, enable CORS for the Foundry origin. For local testing this is often `http://localhost:30000`, but it depends on how your Foundry server is hosted.
