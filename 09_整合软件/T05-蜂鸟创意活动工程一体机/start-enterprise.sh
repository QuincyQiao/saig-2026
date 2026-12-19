#!/bin/sh
# 蜂鸟创意 · 活动工程四步一体机 (fengniao-t05) · 8826
set -eu
cd "$(dirname "$0")"
umask 077
test -f server.mjs || { echo "请将脚本放在应用 server.mjs 旁" >&2; exit 1; }
test -f .env || { echo "请复制 .env.example 为 .env 并设置管理员 PIN" >&2; exit 1; }
export ENTERPRISE_LOCK=1
node --env-file=.env -e '
  if (Number(process.versions.node.split(".")[0]) < 22 || !/^[0-9]{4,16}$/.test(process.env.ENTERPRISE_ADMIN_PIN || "")) {
    console.error("需要 Node.js 22 以上版本及 4 至 16 位数字管理员 PIN")
    process.exit(1)
  }'
exec node --env-file=.env --title=fengniao-t05 server.mjs
