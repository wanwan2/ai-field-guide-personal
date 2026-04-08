import "dotenv/config";
import OpenAI from "openai";
import readline from "readline";

const client = new OpenAI({
  baseURL: process.env.OLLAMA_BASE_URL,
  apiKey: process.env.OLLAMA_API_KEY,
});

const tools = [
  {
    name: "lookup_docs",
    description: "根据关键词返回本地知识库中匹配的段落",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "问题或关键词" },
        max_results: {
          type: "integer",
          description: "返回的段落数量上限",
          default: 2,
        },
      },
      required: ["query"],
    },
  },
  {
    name: "simple_math",
    description: "计算简单算术表达式，支持 + - * /",
    input_schema: {
      type: "object",
      properties: {
        expression: { type: "string", description: "算术表达式" },
      },
      required: ["expression"],
    },
  },
];

const knowledgeBase = [
  {
    id: "deploy",
    title: "本地部署建议",
    text: "在银行或金融场景部署 Ollama 时，优先在内网服务器拉起模型，并使用 TLS 保护与前端系统的通信。",
  },
  {
    id: "tools",
    title: "Agent 工具设计",
    text: "设计工具时要写清楚描述和参数结构，模型靠 description 判断什么时候调用，用 schema 保证参数合法。",
  },
  {
    id: "evaluation",
    title: "验证 Agent 输出",
    text: "用 expectedAnswer 的关键词检查回答，记录 tool_use log，持续观察是否出现循环调用工具的情况。",
  },
];

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});

function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

function searchKnowledge(query, maxResults = 2) {
  const lowercase = query.toLowerCase();
  return knowledgeBase
    .map((doc) => ({
      ...doc,
      matchScore: doc.text.toLowerCase().includes(lowercase) ? 1 : 0,
    }))
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, maxResults);
}

function evaluateMath(expression) {
  try {
    // eslint-disable-next-line no-new-func
    const result = Function(`return ${expression}`)();
    if (!Number.isFinite(result)) {
      throw new Error("表达式无法计算");
    }
    return result.toString();
  } catch (error) {
    return `计算失败：${error.message}`;
  }
}

async function executeTool(toolName, input) {
  if (toolName === "lookup_docs") {
    const matches = searchKnowledge(input.query, input.max_results || 2);
    return matches
      .map(
        (doc, index) =>
          `参考 ${index + 1}: ${doc.title} - ${doc.text}`
      )
      .join("\n");
  }

  if (toolName === "simple_math") {
    return evaluateMath(input.expression);
  }

  return "未实现的工具";
}

function detectSimulatedTool(userInput) {
  const lower = userInput.toLowerCase();
  if (lower.includes("查") || lower.includes("文档") || lower.includes("实体")) {
    return { tool: "lookup_docs", input: { query: userInput, max_results: 2 } };
  }
  if (lower.includes("计算") || lower.includes("算术") || lower.includes("多少")) {
    return { tool: "simple_math", input: { expression: userInput.match(/[-+*/0-9 .]+/)?.[0] || "0" } };
  }
  return null;
}

async function runAgentLoop() {
  const messages = [
    {
      role: "system",
      content: [
        {
          type: "text",
          text:
            "你是一个金融 AI 工程师，遇到问题时优先调用 tools，然后再生成最终回答，务必引用参考段落编号。",
        },
      ],
    },
  ];

  while (true) {
    const userInput = await prompt("用户：");
    if (!userInput || userInput.toLowerCase() === "exit") {
      console.log("结束会话");
      break;
    }

    messages.push({
      role: "user",
      content: [{ type: "text", text: userInput }],
    });

    const simulated = detectSimulatedTool(userInput);
    if (simulated) {
      const toolResult = await executeTool(simulated.tool, simulated.input);
      const note = `（系统模拟 ${simulated.tool}）`;
      console.log(`模拟工具 ${simulated.tool} 返回：\n${toolResult}`);
      messages.push({
        role: "assistant",
        content: [{ type: "text", text: `调用 ${simulated.tool} ${note}` }],
      });
      messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: `simulate_${simulated.tool}`,
            content: toolResult,
          },
        ],
      });
    }

    let turnComplete = false;
    while (!turnComplete) {
      const completion = await client.chat.completions.create({
        model: process.env.OLLAMA_CHAT_MODEL,
        messages,
        temperature: 0.3,
      });

      const choice = completion.choices[0];
      const contentBlocks = Array.isArray(choice.message.content)
        ? choice.message.content
        : [
            {
              type: "text",
              text: String(choice.message.content ?? "").trim(),
            },
          ];
      const toolUse = contentBlocks.find((block) => block.type === "tool_use");

      if (toolUse) {
        const toolResult = await executeTool(toolUse.name, toolUse.input);
        console.log(`执行工具 ${toolUse.name}，返回：\n${toolResult}`);

        messages.push({
          role: "assistant",
          content: contentBlocks,
        });

        messages.push({
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: toolUse.id,
              content: toolResult,
            },
          ],
        });

        // 继续当前轮，让模型根据 tool result 再回答一次
        continue;
      }

      const textBlocks = contentBlocks
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim();

      console.log("\nAgent：", textBlocks);
      messages.push({
        role: "assistant",
        content: contentBlocks,
      });
      turnComplete = true;
    }
  }

  rl.close();
}

runAgentLoop().catch((error) => {
  console.error("运行失败：", error.message);
  rl.close();
  process.exit(1);
});
