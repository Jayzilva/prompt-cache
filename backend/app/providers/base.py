from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from app.models.schemas import ChatCompletionRequest, ChatCompletionResponse


class LLMProvider(ABC):
    name: str

    @abstractmethod
    async def chat_completion(
        self, request: ChatCompletionRequest, api_key: str
    ) -> ChatCompletionResponse:
        ...

    @abstractmethod
    async def chat_completion_stream(
        self, request: ChatCompletionRequest, api_key: str
    ) -> AsyncIterator[str]:
        ...

    @abstractmethod
    def supports_model(self, model: str) -> bool:
        ...
