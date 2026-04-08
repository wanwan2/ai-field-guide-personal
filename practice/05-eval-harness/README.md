# 练习 05：Evaluation Harness

这个项目是对前面实践的收敛，搭一套 **eval harness** 来量化你写的 RAG/Agent 输出。它会：

1. 用 `knowledgeBase` 里的短文跑 embedding（`embeddinggemma`）。
2. 把 eval case 的 `question` 变成 embedding，检索 topK 参考段落后拼 prompt。
3. 调用 `gemma3:4b` 生成回答，计算 `expectedKeywords` 的覆盖率。
4. 如果 `shouldRefuse` 是 true，还会判断回答里是否有“拒绝”、“不能”等术语。
5. 控制台打印每个 case 的参考文档、模型回答、覆盖率、拒绝判断，并汇总 PASS/REVIEW 结论。

## 运行方式

1. `practice/05-eval-harness/.env` 和其他练习一致，指向本地 Ollama。（确保 `gemma3:4b` 与 `embeddinggemma` 已经拉取）
2. 安装依赖：`npm install openai dotenv`
3. 运行全部 case：`npm start`
4. 运行单个 case（例如 `agent-refusal`）：  
   ```
   npm start -- --case=agent-refusal
   ```
5. 每次执行后观察 console 里的关键词覆盖率、拒绝判断、以及最终的 PASS/NEEDS REVIEW。

## 定制思路

- 想评估新问题，直接在 `evalCases` 里加条目、设置 `expectedKeywords` 和 `shouldRefuse`。  
- `coverage >= 60%` 被看作 PASS，后续可以改成用 `LLM-as-Judge` 打分或对答案的引用数量（`topDocs.length`）作门槛。  
- 如果你在未来写了标准化的 eval dataset（CSV/JSON），可以把它读入这份 harness。  

这套 harness 就是未来面试里说“我构建了 eval harness”时的基本结构，你也可以拿它作为 05 练习的起点继续拓展。需要我帮你把结果写入文件或加上简单的评分图表吗？*** End Patch<!>*** తిర```
