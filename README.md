# Speech to Text FVTT

Foundry VTT 채팅 입력창에 음성 받아쓰기를 넣는 클라이언트 전용 모듈입니다.

## 기능

- 떠 있는 마이크 버튼으로 받아쓰기 시작/중지
- 채팅 입력창 옆 보조 마이크 버튼
- 기본 단축키 `F9`
- 기본 언어 `ko-KR`
- 최종 인식 텍스트를 Foundry 채팅 입력창의 커서 위치에 자동 삽입
- 옵션으로 받아쓰기 종료 시 채팅 자동 전송
- 브라우저 Web Speech API와 외부 HTTP STT 서버 모드 지원

## 설치

1. `speech-to-text-fvtt` 폴더를 Foundry 사용자 데이터의 `Data/modules/` 아래에 복사합니다.
2. Foundry를 새로고침하거나 재시작합니다.
3. 월드의 `Manage Modules`에서 `Speech to Text FVTT`를 활성화합니다.
4. 채팅 탭을 열고 마이크 버튼 또는 `F9`를 눌러 사용합니다.

릴리스 ZIP을 사용할 경우 ZIP 안의 최상위 폴더가 반드시 `speech-to-text-fvtt`여야 합니다.

## 권장 환경

브라우저 기본 모드는 `window.SpeechRecognition` 또는 `window.webkitSpeechRecognition`을 사용합니다. Chrome과 Foundry Electron 앱이 가장 현실적인 대상입니다. Firefox 등 일부 브라우저는 브라우저 음성 인식을 지원하지 않을 수 있습니다.

마이크 권한이 차단되어 있으면 동작하지 않습니다. 외부 접속 주소에서 Foundry를 열 때는 브라우저의 보안 정책에 따라 HTTPS 또는 신뢰된 로컬 주소가 필요할 수 있습니다.

## 설정

Foundry의 모듈 설정에서 조정합니다.

- `Speech recognition provider`: `Browser Web Speech API` 또는 `External HTTP server`
- `Recognition language`: `ko-KR`, `en-US`, `ja-JP` 등
- `Keep listening until stopped`: 버튼을 다시 누를 때까지 계속 듣기
- `Show interim transcript`: 중간 인식 결과 표시
- `Send chat when dictation stops`: 받아쓰기 종료 후 즉시 전송

## 외부 HTTP STT 서버 계약

외부 서버 모드는 버튼을 누르면 녹음을 시작하고, 다시 누르면 녹음 파일을 HTTP POST로 보냅니다.

요청:

- Method: `POST`
- Body: `multipart/form-data`
- Audio field: 기본값 `audio`
- Extra field: `language`

응답은 둘 중 하나면 됩니다.

```json
{ "text": "인식된 문장" }
```

또는 일반 텍스트:

```text
인식된 문장
```

브라우저에서 Foundry origin으로 호출하므로 외부 서버는 CORS를 허용해야 합니다.

## 수동 API

콘솔이나 매크로에서 사용할 수 있습니다.

```js
game.modules.get("speech-to-text-fvtt").api.toggle();
game.modules.get("speech-to-text-fvtt").api.start();
game.modules.get("speech-to-text-fvtt").api.stop();
game.modules.get("speech-to-text-fvtt").api.insertText("hello");
```

## 라이선스

cyy1133이 작성한 코드와 문서에는 [MIT + No Capture 라이선스(MITNC-1.1)](LICENSE)가 적용됩니다.
제3자 자료에는 각 권리자의 이용 조건이 적용됩니다.
