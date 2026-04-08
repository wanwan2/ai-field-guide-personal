#!/bin/bash

# 用法: ./scripts/new-demo.sh 04-demo-name
# 在 practice/ 下新建一个本地 LLM demo，自动配置好结构

set -e

NAME=$1

if [ -z "$NAME" ]; then
  echo "用法: ./scripts/new-demo.sh <demo名称>"
  echo "例如: ./scripts/new-demo.sh 04-rag-demo"
  exit 1
fi

DEMO_DIR="practice/$NAME"

if [ -d "$DEMO_DIR" ]; then
  echo "错误: $DEMO_DIR 已存在"
  exit 1
fi

mkdir -p "$DEMO_DIR"

cat > "$DEMO_DIR/package.json" << EOF
{
  "name": "$NAME",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node index.js"
  }
}
EOF

if [ -f "practice/.env" ]; then
  cp practice/.env "$DEMO_DIR/.env"
  echo "已复制 practice/.env 到 $DEMO_DIR/.env"
else
  cat > "$DEMO_DIR/.env" << EOF
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
OLLAMA_API_KEY=ollama
OLLAMA_CHAT_MODEL=qwen3:8b
OLLAMA_EMBED_MODEL=embeddinggemma
EOF
  echo "已创建默认 .env 文件"
fi

cat > "$DEMO_DIR/index.js" << EOF
// 练习目标：
import "dotenv/config";
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

async function main() {
  // 在这里写你的代码
}

main().catch((error) => {
  console.error("运行失败:", error.message);
  process.exit(1);
});
EOF

echo ""
echo "✓ 已创建 $DEMO_DIR"
echo "✓ 如需依赖，请在该目录执行 npm install"
echo ""
echo "开始写代码: code $DEMO_DIR/index.js"
