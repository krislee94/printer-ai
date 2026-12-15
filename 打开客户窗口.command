#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "启动需要 Node.js 20 或更高版本。本工具不会联网安装。"
  read -r "?按回车键退出"
  exit 1
fi
if ! node scripts/launcher.mjs customer; then
  if [[ -t 0 && "${PRINTER_NO_OPEN:-0}" != "1" ]]; then
    read -r "?按回车键退出"
  fi
  exit 1
fi
