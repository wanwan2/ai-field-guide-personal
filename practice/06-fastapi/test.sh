curl -X POST http://localhost:11434/v1/chat/completions -H "Content-Type: application/json" -d '{"model": "gemma3:4b", "messages": [{"role": "user", "content": "hello"}]}'
