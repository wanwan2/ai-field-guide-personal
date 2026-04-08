import "dotenv/config";
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

async function main() {
  const response = await client.chat.completions.create({
    model: process.env.OLLAMA_CHAT_MODEL,
    temperature: 0.7,
    messages: [
      {
        role: "system",
        content: "你是一个简洁的 AI 助手，回答控制在 1 到 2 句话内。",
      },
      {
        role: "user",
        content: "你好，请用一句话介绍你自己。",
      },
    ],
  });

  console.log(response.choices[0].message.content);
  console.log("接下来调用 embedding 模型，确认向量转换通路。");
  await runEmbeddings();
}

async function runEmbeddings() {
  const batchedTexts = [
    "Ollama 是一个本地模型运行平台。",
    "Embeddings 把文字转换为向量，表示语义距离。",
  ];

  const embedResponse = await client.embeddings.create({
    model: process.env.OLLAMA_EMBED_MODEL,
    input: batchedTexts,
  });

  if (!embedResponse.data) {
    console.error("没有拿到 embedding，检查模型名和配置。");
    return;
  }

  batchedTexts.forEach((text, index) => {
    const vector = embedResponse.data[index].embedding;
    console.log(`文本 ${index + 1}:`, text);
    console.log(`向量（前 5 维）：`, vector.slice(0, 5));
  });
}

main().catch((error) => {
  console.error("运行失败:");
  console.error(error.message);
  process.exit(1);
});
