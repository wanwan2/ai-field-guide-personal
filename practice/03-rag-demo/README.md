# 练习 03：RAG + Embeddings

从本地知识库中检索相关段落，再调用 Ollama 输出回答。涵盖文档 embeddings、向量搜索和 prompt 拼接逻辑，目标是手写一套最小可用的 RAG 流程。

## 运行步骤

1. 启动 Ollama 服务并确保 `gemma3:4b` 与 `embeddinggemma` 模型都已经 `pull` 并 `run`。
2. 安装依赖：`npm install`。
3. 运行：`npm start "你的问题"`，例如：
   ```
   npm start "Ollama 是什么？"
   ```
4. 观察输出来看有哪些参考段落被检索到，以及最终回答。

这个 demo 把 `knowledgeBase`、`runRag`、`rankDocuments` 串联起来，`knowledgeBase` 里可以手动贴入金融、行业文档，`rankDocuments` 的 `topK`/`minScore` 控制检索数量和质量；`buildPrompt` 则把被选出来的参考段落和问题拼成一个带上下文的 prompt 发给模型。

## 文件说明

- `index.js` - RAG demo 的主逻辑：计算文档和 query 的 embeddings、用余弦相似度排序、拼接上下文、调用 `chat.completions.create`。
- `.env` - 指定 Ollama 服务地址、Key、chat + embedding 模型名称。
- `package.json` - 保持与其他练习一致的 Node + `type: module` 配置。

## 练习建议

1. 用自己的金融或业务文档扩充 `knowledgeBase`，每次运行 `npm start "<问题>"` 看被检索到的段落是否贴近问题。
2. 在 `runRag` 增加 `debug` 模式，打印每条文档的 score、拼接后的 prompt 以及 LLM 返回的原始内容，验证上下文是否正确送进模型。
3. 改写 `buildPrompt`，让 context 里每段包含 `【编号】标题：内容`，并在 prompt 末尾提醒“请在回答中用【编号】标注使用了哪些段落”。
4. 加一个简单的 `eval`：定义 `expectedAnswer`（可理解为包含几个关键词的数组，例如 `["embedding", "本地模型", "隐私"]`），用 `expectedAnswer.every((word) => answer.includes(word))` 去检查输出是否覆盖要点，作为 QA 的 baseline。
