# Mini MIDI DAW

서버 없이 설치해서 실행하는 데스크톱 MIDI 작곡 앱 MVP입니다.

현재 버전은 외부 음원 다운로드 없이 바로 소리가 나도록 WebAudio 기반의 간단한 내장 신스를 사용합니다. SoundFont 악기는 다음 단계에서 붙이기 쉽게 `soundfonts/` 폴더를 준비해두었습니다.

## WSL에서 실행

WSLg가 켜져 있는 Windows 11 WSL 환경이라면:

```bash
cd /mnt/c/Users/c/Documents/ptroject_codex/midi-daw-mvp
npm install
npm start
```

만약 Electron 창이 WSL에서 뜨지 않으면 Windows PowerShell에서 실행하세요:

```powershell
cd C:\Users\c\Documents\ptroject_codex\midi-daw-mvp
npm.cmd install
npm.cmd start
```

## 설치 파일 빌드

Windows 설치 파일을 만들려면:

```powershell
npm.cmd run dist
```

빌드가 끝나면 `dist/` 폴더에 설치 파일이 생성됩니다.

## 현재 기능

- 피아노롤 노트 입력
- 재생 / 정지 / 루프 재생
- BPM, 패턴 길이, 노트 길이, 볼륨 조절
- 트랙 추가
- 트랙별 악기 선택
- 프로젝트 저장 / 불러오기 (`.mmdaw`)
- MIDI 파일 내보내기 (`.mid`)
- 서버 없이 Electron 앱으로 실행

## 다음 단계 추천

1. 무료 General MIDI SoundFont를 `soundfonts/` 폴더에 배치
2. FluidSynth 또는 SoundFont 재생 라이브러리 연결
3. 트랙별 General MIDI 프로그램 번호 매핑
4. WAV 내보내기 추가

추천 무료 음원 후보:

- MuseScore General SoundFont
- FluidR3 GM 계열 SoundFont
- VSCO 2 Community Edition

배포용 앱에 음원을 포함하려면 각 음원의 라이선스 파일을 함께 보관하세요.
