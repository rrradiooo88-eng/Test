#!/bin/bash
# 필요한 프로그램 중 없는 것만 이 폴더의 .tools 안에 받아서 실행한다. 지울 때는 폴더째 버리면 된다.
cd "$(dirname "$0")" || exit 1
T="$PWD/.tools"; mkdir -p "$T"
stop() { echo; echo "$1"; echo "엔터를 누르면 닫힙니다."; read -r; exit 1; }
get() { # 주소, 풀 폴더, 벗겨 낼 겹 수
  rm -rf "$2.part"; mkdir -p "$2.part"
  curl -fL --retry 3 --progress-bar "$1" -o "$2.part.tgz" && tar xzf "$2.part.tgz" -C "$2.part" --strip-components "$3" || { rm -rf "$2.part" "$2.part.tgz"; return 1; }
  rm -rf "$2" "$2.part.tgz"; mv "$2.part" "$2"
}
[ "$(uname -s)" = Darwin ] || stop "맥에서만 쓰는 실행 파일입니다."
V=$(sw_vers -productVersion 2>/dev/null | cut -d. -f1)
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then N=arm64; U=aarch64; NEED=14; else N=x64; U=x86_64; NEED=13; fi
[ "${V:-0}" -ge $NEED ] || stop "맥오에스 $NEED 이상이 필요합니다. 지금은 ${V:-알 수 없음}입니다."
export PATH="$T/node/bin:$T/uv:/Applications/Ollama.app/Contents/Resources:/opt/homebrew/bin:/usr/local/bin:$PATH:$T/ollama"

if ! node -e 'process.exit(+process.versions.node.split(".")[0] < 22)' 2>/dev/null; then
  echo "실행 도구를 받습니다."
  F=$(curl -fsL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | awk "/darwin-$N.tar.gz/{print \$2}")
  [ -n "$F" ] && get "https://nodejs.org/dist/latest-v22.x/$F" "$T/node" 1 || stop "실행 도구를 받지 못했습니다. 인터넷을 확인해 주세요."
fi
if ! command -v ollama >/dev/null; then
  echo "대답 프로그램(올라마)을 받습니다."
  get https://github.com/ollama/ollama/releases/latest/download/ollama-darwin.tgz "$T/ollama" 0 || stop "올라마를 받지 못했습니다. 인터넷을 확인해 주세요."
fi
if ! command -v uv >/dev/null; then
  echo "음성 설치 도구를 받습니다."
  get "https://github.com/astral-sh/uv/releases/latest/download/uv-$U-apple-darwin.tar.gz" "$T/uv" 1 || stop "음성 설치 도구를 받지 못했습니다. 인터넷을 확인해 주세요."
fi
hash -r
node start.mjs || stop "위에 나온 안내를 확인해 주세요."
