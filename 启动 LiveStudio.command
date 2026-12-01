#!/bin/zsh -l
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null; then
  print -u2 '请安装 Node.js 22 或更新版本后双击启动。'
  exit 1
fi
exec npm run live -- "$@"
