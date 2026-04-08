from fastapi import FastAPI
from pydantic import BaseModel
import requests  # 直接发 HTTP 请求，和 curl 一样

app = FastAPI()

OLLAMA_URL = "http://localhost:11434/v1/chat/completions"

# 定义请求结构
class ChatRequest(BaseModel):
    message: str
    temperature: float

# 定义返回结构
class ChatResponse(BaseModel):
    reply: str


@app.get("/")
def root():
    return {"message": "hello"}


@app.get("/hello/{name}")
def hello(name: str):
    return {"message": f"hello,{name}"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    # 直接发 HTTP POST，和 curl 一样
    response = requests.post(OLLAMA_URL, json={
        "model": "gemma3:4b",
        "messages": [
            {"role": "user", "content": req.message}
        ],
        "temperature": req.temperature,
    })

    # response.json() 把返回的 JSON 字符串解析成 Python 字典
    data = response.json()

    # 取出 LLM 回复的文字，结构和 curl 返回的一样
    reply_text = data["choices"][0]["message"]["content"]

    return {"reply": reply_text}
