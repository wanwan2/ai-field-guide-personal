#!/bin/bash

# 用法: ./scripts/init-practice.sh 01-first-api-call
# 在 practice/ 下创建一个新的本地 LLM 练习项目

set -e

if [ -z "$1" ]; then
  echo "用法: ./scripts/init-practice.sh <项目名>"
  echo "例如: ./scripts/init-practice.sh 01-first-api-call"
  exit 1
fi

PROJECT_NAME=$1
BASE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PRACTICE_DIR="$BASE_DIR/practice"
TARGET_DIR="$PRACTICE_DIR/$PROJECT_NAME"

if [ -d "$TARGET_DIR" ]; then
  echo "目录已存在: $TARGET_DIR"
  exit 1
fi

echo "创建练习项目: $TARGET_DIR"
mkdir -p "$TARGET_DIR"

if [ ! -d "$PRACTICE_DIR" ]; then
  mkdir -p "$PRACTICE_DIR"
fi

if [ ! -f "$PRACTICE_DIR/.gitignore" ]; then
  cat > "$PRACTICE_DIR/.gitignore" << EOF
node_modules/
.env
EOF
fi

# package.json
cat > "$TARGET_DIR/package.json" << EOF
{
  "name": "$PROJECT_NAME",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "start": "node index.js"
  }
}
EOF

# .env
cat > "$TARGET_DIR/.env" << EOF
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
OLLAMA_API_KEY=ollama
OLLAMA_CHAT_MODEL=qwen3:8b
OLLAMA_EMBED_MODEL=embeddinggemma
EOF

# index.js 模板
cat > "$TARGET_DIR/index.js" << EOF
import "dotenv/config";
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

async function main() {
  const completion = await client.chat.completions.create({
    model: process.env.OLLAMA_CHAT_MODEL,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: "你是一个简洁的 AI 助手。",
      },
      {
        role: "user",
        content: "你好，请用一句话介绍你自己。",
      },
    ],
  });

  console.log(completion.choices[0].message.content);
}

main().catch((error) => {
  console.error("运行失败:", error.message);
  process.exit(1);
});
EOF

# 安装依赖
echo "安装依赖..."
cd "$TARGET_DIR" && npm install openai dotenv --save

echo ""
echo "完成！下一步："
echo "1. 确认 Ollama 已安装并运行"
echo "2. 拉取模型，例如：ollama pull qwen3:8b 和 ollama pull embeddinggemma"
echo "3. cd practice/$PROJECT_NAME"
echo "4. npm start"
