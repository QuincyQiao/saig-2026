#!/bin/sh
# 无障碍咖啡厅 · 智慧排班与薪酬系统 (34) · 8834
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
  }
  console.log("咖啡厅企业服务启动端口 " + (process.env.PORT || 8834))'
exec node --env-file=.env server.mjs
