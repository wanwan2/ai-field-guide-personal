import "dotenv/config";
import OpenAI from "openai";
import readline from "readline";

// 用于生成 prompt 时提示模型行为的 system 信息
const systemPrompt =
  "你是一个有金融背景的 AI 工程师，遇到业务问题时优先调用工具 queryKnowledge 或 executeMath，拿到信息后再生成最终回答。回答要引用参考编号，遇到不懂的问题要明确告诉用户。";

const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

// 简化的知识库，后续可以替换成真实行业文档
const knowledgeBase = [
  {
    id: "deployment",
    title: "本地部署最佳实践",
    text: "在内网部署 Ollama 时应先把模型镜像缓存到内部仓库，前端只能通过 VPN 访问，所有日志写入审计系统。",
  },
  {
    id: "cost-control",
    title: "控制成本",
    text: "Embedding 只对最常问的问题做 cache，可以用 topK=3 去掉低得分片段、并定期清理不常用向量表。",
  },
  {
    id: "evaluation",
    title: "答复评估",
    text: "用 expectedAnswer 的关键词检查回答，观察是否引用了挖掘出的源，计算 precision/recall 作为质量指标。",
  },
  {
    id: "agent-tools",
    title: "工具设计原则",
    text: "每个工具都需要参数 schema 和 clear description。模型会根据 description 判断何时调用，用 schema 约束输入避免调用失败。",
  },
];

let knowledgeStore = null;
const mathHistory = [];

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    question: null,
    topK: 3,
    minScore: 0.15,
    debug: false,
    expectedAnswer: ["本地", "embedding"],
  };

  args.forEach((arg) => {
    if (arg.startsWith("--question=")) {
      options.question = arg.split("=")[1];
    } else if (arg.startsWith("--topk=")) {
      options.topK = Number(arg.split("=")[1]) || options.topK;
    } else if (arg.startsWith("--minscore=")) {
      options.minScore = Number(arg.split("=")[1]) || options.minScore;
    } else if (arg === "--debug") {
      options.debug = true;
    }
  });

  return options;
}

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
  const response = await client.embeddings.create({
    model: process.env.OLLAMA_EMBED_MODEL,
    input: texts,
  });

  if (!response.data) {
    throw new Error("无法获取 embedding，请确认模型名是否正确。");
  }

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

async function lookupDocs(query, { topK = 3, minScore = 0.15, debug = false } = {}) {
  const store = await ensureKnowledgeStore();
  const queryEmbedResponse = await client.embeddings.create({
    model: process.env.OLLAMA_EMBED_MODEL,
    input: [query],
  });

  if (!queryEmbedResponse.data) {
    throw new Error("query embedding 失败。");
  }

  const queryEmbedding = queryEmbedResponse.data[0].embedding;
  const candidates = store
    .map((doc) => ({
      ...doc,
      score: cosineSimilarity(queryEmbedding, doc.embedding),
    }))
    .filter((doc) => doc.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (debug) {
    console.log("【lookup_docs】score 排序：");
    candidates.forEach((doc) => {
      console.log(`  ${doc.title} (score ${doc.score.toFixed(4)})`);
    });
  }

  return candidates;
}

function evaluateMath(expression) {
  try {
    // 在严格受控的环境下使用 Function 实现简单运算
    const result = Function(`return ${expression}`)();
    if (!Number.isFinite(result)) {
      throw new Error("结果不是有限数值");
    }
    mathHistory.push({ expression, result });
    return `${expression} = ${result}`;
  } catch (error) {
    return `无法计算：${error.message}`;
  }
}

function detectSimulatedAction(text) {
  const lower = text.toLowerCase();
  if (lower.includes("查") || lower.includes("文档") || lower.includes("参考")) {
    return { tool: "lookup_docs", payload: { query: text } };
  }
  if (lower.includes("计算") || lower.includes("多少") || lower.includes("+")) {
    return { tool: "simple_math", payload: { expression: text.replace(/[^\d.+\-*/()]/g, "") || "0" } };
  }
  return null;
}

async function runAgentTurn(userInput, options) {
  const messages = [
    {
      role: "system",
      content: [{ type: "text", text: systemPrompt }],
    },
  ];

  const simulated = detectSimulatedAction(userInput);
  if (simulated) {
    let toolResult;
    if (simulated.tool === "lookup_docs") {
      const docs = await lookupDocs(userInput, options);
      toolResult = docs
        .map(
          (doc, index) =>
            `参考 ${index + 1} 【${doc.title}】(${doc.score.toFixed(4)})：${doc.text}`
        )
        .join("\n");
    } else {
      toolResult = evaluateMath(simulated.payload.expression);
    }

    console.log(`模拟工具 ${simulated.tool} 返回：\n${toolResult}`);

    messages.push({
      role: "assistant",
      content: [{ type: "text", text: `模拟调用 ${simulated.tool}，结果附后。` }],
    });

    messages.push({
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: `simulate_${simulated.tool}_${Date.now()}`,
          content: toolResult,
        },
      ],
    });
  }

  messages.push({
    role: "user",
    content: [{ type: "text", text: userInput }],
  });

  const completion = await client.chat.completions.create({
    model: process.env.OLLAMA_CHAT_MODEL,
    messages,
    temperature: 0.3,
  });

  const choice = completion.choices[0];
  const rawContent = choice.message.content;
  const contentBlocks = Array.isArray(rawContent)
    ? rawContent
    : [{ type: "text", text: String(rawContent ?? "").trim() }];

  const answer = contentBlocks
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  if (options.debug) {
    console.log("【runAgentTurn】最终 prompt：");
    messages.forEach((msg) => {
      const text = msg.content
        .map((block) => block.text || "")
        .join("\n")
        .trim();
      console.log(`  ${msg.role}: ${text}`);
    });
  }

  console.log("\n模型回答：");
  console.log(answer);

  const pass = options.expectedAnswer.every((keyword) =>
    answer.includes(keyword)
  );

  console.log(
    `关键词评估（${options.expectedAnswer.join(", ")}）：${
      pass ? "覆盖完毕" : "缺失某些关键词"
    }`
  );
}

async function main() {
  const options = parseArgs();
  if (options.question) {
    await runAgentTurn(options.question, options);
    rl.close();
    return;
  }

  while (true) {
    const userInput = await prompt("请输入问题（exit 退出）：");
    if (!userInput || userInput.toLowerCase() === "exit") {
      console.log("结束会话");
      break;
    }
    await runAgentTurn(userInput, options);
  }

  rl.close();
}

main().catch((error) => {
  console.error("运行失败：", error.message);
  rl.close();
  process.exit(1);
});
