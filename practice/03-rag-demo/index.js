import "dotenv/config";
import OpenAI from "openai";

// 原始知识文档，用来构成一个小型知识库，后续会被 embedding 并用于检索
const knowledgeBase = [
  {
    id: "ollama-bottom",
    title: "本地模型服务器",
    text: "Ollama 是一个在本地或私有机房运行大型语言模型的平台，可以像调用云端 API 一样请求，但所有数据都保持在自己控制的环境里。",
  },
  {
    id: "embedding-flow",
    title: "Embedding 流程",
    text: "先把文档转成 embedding，搜索时把问题也转成 embedding，再用余弦相似度找最近的几段，最后把这些段落拼进 prompt 让 LLM 回答。",
  },
  {
    id: "rag-layers",
    title: "RAG 三层结构",
    text: "RAG 由数据层（文档）、检索层（embedding + 向量搜索）和生成层（LLM）构成。数据层保证语料覆盖，检索层负责找出与问题相似的片段，生成层则把检索结果整合成答案。",
  },
  {
    id: "evaluation-help",
    title: "Evaluation 的核心指标",
    text: "衡量 RAG 质量时关注三个指标：retrieval precision、LLM 输出覆盖的关键信息、置信度/引用正确率。可以用 expectedAnswer 的关键字列表评估答案是否包含主要点。",
  },
];

// 初始化 OpenAI SDK，通过 .env 指向 Ollama HTTP 接口
const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

// 缓存文档 embedding，避免重复计算
let knowledgeStore;

// 余弦相似度函数，用于度量两条 embedding 向量的语义接近程度
function cosineSimilarity(a, b) {
  const dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
  const normA = Math.sqrt(a.reduce((sum, value) => sum + value * value, 0));
  const normB = Math.sqrt(b.reduce((sum, value) => sum + value * value, 0));
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (normA * normB);
}

async function buildKnowledgeStore() {
  const texts = knowledgeBase.map((doc) => doc.text);
  // 把所有文档一次性送给 embedding 模型，获取向量
  const response = await client.embeddings.create({
    model: process.env.OLLAMA_EMBED_MODEL,
    input: texts,
  });

  if (!response.data) {
    throw new Error("Embeddings 调用失败，无法建立知识库。");
  }

  // 每个文档附加 embedding 向量，构成知识库条目
  return knowledgeBase.map((doc, index) => ({
    ...doc,
    embedding: response.data[index].embedding,
  }));
}

async function ensureKnowledgeStore() {
  if (!knowledgeStore) {
    knowledgeStore = await buildKnowledgeStore();
  }
  return knowledgeStore;
}

function rankDocuments(queryEmbedding, store, topK = 2, minScore = 0) {
  const scored = store
    .map((doc) => ({
      ...doc,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
    }))
    .filter((doc) => doc.score >= minScore)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK);
}

function buildPrompt(question, docs) {
  // 把检索到的参考段落拼接成 prompt context，并标记编号
  const context = docs
    .map(
      (doc, index) =>
        `参考 ${index + 1} (${doc.title})：${doc.text}`
    )
    .join("\n");

  return `你是一名专业的 AI 工程师，参考下面的资料回答问题。\n${context}\n\n问题：${question}\n如果参考资料无法回答，请直接说明。`;
}

async function runRag(question) {
  const store = await ensureKnowledgeStore();
  const queryEmbedResponse = await client.embeddings.create({
    model: process.env.OLLAMA_EMBED_MODEL,
    input: [question],
  });

  if (!queryEmbedResponse.data) {
    throw new Error("Query embedding 失败。");
  }

  const queryEmbedding = queryEmbedResponse.data[0].embedding;
  const topDocs = rankDocuments(queryEmbedding, store, 2, 0.1);

  console.log("检索到的参考资料：");
  topDocs.forEach((doc, index) => {
    console.log(`  ${index + 1}. ${doc.title} （score: ${doc.score.toFixed(4)}）`);
  });

  const userPrompt = buildPrompt(question, topDocs);

  const completion = await client.chat.completions.create({
    model: process.env.OLLAMA_CHAT_MODEL,
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content:
          "你是一个严谨的 AI 工程师。回答时只引用参考资料里的内容，回答结尾标注来源编号。",
      },
      {
        role: "user",
        content: userPrompt,
      },
    ],
  });

  return completion.choices[0].message.content;
}

async function main() {
  // 允许命令行传入问题，默认问题为本地部署能力
  const question =
    process.argv.slice(2).join(" ") ||
    "Ollama 支持在本地部署模型吗？";

  console.log(`\n问题：${question}`);
  const answer = await runRag(question);
  console.log("\nLLM 回答：");
  console.log(answer);
}

main().catch((error) => {
  console.error("执行失败：", error.message);
  process.exit(1);
});
