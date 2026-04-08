# 练习 04：Agent 多轮 + 工具调用

目标是让 Ollama 充当自主决策的 Agent：模型既能回答问题，也能决定“该不该调用工具”，并根据工具返回内容继续推理。

## 主要机制

- `tools` 定义了 `lookup_docs` 和 `simple_math`，模型通过 `description` 判断何时调用，参数由 `input_schema` 保证结构。
- `runAgentLoop` 循环读取终端输入，遇到 `tool_use` block 就调 `executeTool` 执行，并把 `tool_result` 送回模型，直到模型给出 `text` block。
- 会话一直开放，输入 `exit` 或空行结束。

## 运行方式

1. 确认 `.env` 中 `OLLAMA_CHAT_MODEL=gemma3:4b` 已经可用（使用 `ollama run gemma3:4b` 保持模型运行）。
2. 安装依赖：`npm install openai dotenv`（如果还没装）。
3. 启动 Agent：`npm start`，输入问题并观察模型是否调用工具。
4. 演示问题：`"本地部署有哪些注意点？"`；模型会调用 `lookup_docs` 返回知识库片段，再根据结果生成答案。

## 扩展建议

1. 把 `knowledgeBase` 替换成你自己的金融/行业文档，并让 `lookup_docs` 用 embedding 进行排序。
2. 加工 `simple_math` 输出格式，让模型可以在回答中引用“计算结果”。
3. 把 `tools` 中的 `description` 写得更详细，观察模型是否更精准地选择工具。
4. 把 `runAgentLoop` 封装成 `async function handleTurn(userInput)`，再加上 `history` 限制，模拟真实生产 Agent。
