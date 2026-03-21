import time
import uuid
import json
from collections.abc import AsyncIterator
from openai import AsyncOpenAI
from app.providers.base import LLMProvider
from app.models.schemas import (
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatCompletionChoice,
    ChatMessage,
    UsageInfo,
)

OPENAI_MODELS = {
    "gpt-4o",
    "gpt-4o-mini",
    "gpt-4-turbo",
    "gpt-3.5-turbo",
    "o1",
    "o1-mini",
    "o3-mini",
}


class OpenAIProvider(LLMProvider):
    name = "openai"

    def supports_model(self, model: str) -> bool:
        return model in OPENAI_MODELS or model.startswith("gpt-")

    async def chat_completion(
        self, request: ChatCompletionRequest, api_key: str
    ) -> ChatCompletionResponse:
        client = AsyncOpenAI(api_key=api_key)
        response = await client.chat.completions.create(
            model=request.model,
            messages=[{"role": m.role, "content": m.content} for m in request.messages],
            temperature=request.temperature,
            max_tokens=request.max_tokens,
        )
        return ChatCompletionResponse(
            id=response.id or f"chatcmpl-{uuid.uuid4().hex[:12]}",
            created=response.created or int(time.time()),
            model=response.model or request.model,
            choices=[
                ChatCompletionChoice(
                    index=c.index,
                    message=ChatMessage(
                        role=c.message.role,
                        content=c.message.content or "",
                    ),
                    finish_reason=c.finish_reason,
                )
                for c in response.choices
            ],
            usage=UsageInfo(
                prompt_tokens=response.usage.prompt_tokens if response.usage else 0,
                completion_tokens=response.usage.completion_tokens if response.usage else 0,
                total_tokens=response.usage.total_tokens if response.usage else 0,
            ),
        )

    async def chat_completion_stream(
        self, request: ChatCompletionRequest, api_key: str
    ) -> AsyncIterator[str]:
        client = AsyncOpenAI(api_key=api_key)
        stream = await client.chat.completions.create(
            model=request.model,
            messages=[{"role": m.role, "content": m.content} for m in request.messages],
            temperature=request.temperature,
            max_tokens=request.max_tokens,
            stream=True,
        )
        async for chunk in stream:
            data = {
                "id": chunk.id,
                "object": "chat.completion.chunk",
                "created": chunk.created,
                "model": chunk.model,
                "choices": [
                    {
                        "index": c.index,
                        "delta": {
                            "role": getattr(c.delta, "role", None),
                            "content": getattr(c.delta, "content", None),
                        },
                        "finish_reason": c.finish_reason,
                    }
                    for c in chunk.choices
                ],
            }
            yield f"data: {json.dumps(data)}\n\n"
        yield "data: [DONE]\n\n"
