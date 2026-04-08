# 练习 04-1：Agent 分支项目（Embedding + 工具 + Debug）

这个项目是对 04 的拓展版，强调“工具＋Embedding＋多轮 prompt”三位一体，用来模拟真实 Agent，在你未来迁移到支持 tools 的模型前先掌握 control flow。

## 特点

- **Embedding 驱动的文档检索**：`lookup_docs` 工具调用 Ollama embedding（`embeddinggemma`），计算 query 与知识库内容的余弦相似度并返回 topK 最相关段落。在缺乏工具支持的情况下，我们用代码拼接出 `tool_result` 发送给模型，模拟实际调用效果。
- **多轮 vs CLI 参数**：除了交互式模式（`npm start` 后连续输入问题），还支持 `npm start -- --question="你要问的问题"` 形式一次性执行。通过 `--topk`/`--minscore` 调整检索宽松度，`--debug` 打开详细 prompt + score 日志。
- **引入 `expectedAnswer` 检查**：回答出来后自动用关键词数组（默认 `["本地","embedding"]`）判断核心信息是否被包含，让你了解 evaluation 的起点。
- **数学工具带历史**：`simple_math` 会记录每次的表达式与结果，方便调试复杂算术请求的中间状态。

## 运行步骤

1. 确保 `practice/04-1-agent-branch/.env` 指向本地 Ollama（gemma3:4b + embeddinggemma）。
2. 安装依赖：`npm install openai dotenv`。
3. 执行（交互式）：`npm start`，每次输入问题，遇到“查”、“计算”关键词会自动触发模拟工具；输入 `exit` 结束。
4. 执行（非交互）：`npm start -- --question="比较两个城市的 embedding 方法" --topk=4 --minscore=0.1 --debug`。

## 你可以练习的内容

1. 把 `knowledgeBase` 替换成自己的行业文档，观察 lookup_docs 返回不同片段的行为。
2. 改进 `detectSimulatedAction` 逻辑，让它更智能地识别何时需要调用工具，例如根据模型回答中的“请先给我...”触发。
3. 把 `expectedAnswer` 更新成一个来自实际稿子的关键词列表（比如金融领域），用输出是否覆盖来衡量质量；后续可以把结果写 CSV。
4. 当你迁移到一个支持 tools 的模型时，只需把 `tools` 传进 `chat.completions.create`，并在 `runAgentTurn` 里处理真实的 `tool_use`。目前的模拟结构是最小可转移版本。
