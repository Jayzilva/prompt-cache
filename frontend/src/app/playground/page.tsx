"use client";

import { useState } from "react";
import { api, ChatMessage } from "@/lib/api";

const MODELS = [
  { label: "GPT-4o Mini (OpenAI)", value: "gpt-4o-mini" },
  { label: "GPT-4o (OpenAI)", value: "gpt-4o" },
  { label: "Llama 3.3 70B (Groq)", value: "llama-3.3-70b-versatile" },
  { label: "Llama 3.1 8B (Groq)", value: "llama-3.1-8b-instant" },
  { label: "Mixtral 8x7B (Groq)", value: "mixtral-8x7b-32768" },
];

interface ConversationMessage extends ChatMessage {
  provider?: string;
  keyId?: string;
  cached?: boolean;
  latencyMs?: number;
  tokens?: number;
  requestId?: string;
}

export default function PlaygroundPage() {
  const [model, setModel] = useState("gpt-4o-mini");
  const [temperature, setTemperature] = useState(0.7);
  const [stream, setStream] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    setError(null);

    const userMsg: ConversationMessage = { role: "user", content: input.trim() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const chatMessages = newMessages.map((m) => ({ role: m.role, content: m.content }));

      if (stream) {
        const assistantMsg: ConversationMessage = { role: "assistant", content: "" };
        setMessages([...newMessages, assistantMsg]);

        for await (const chunk of api.chatStream({
          model,
          messages: chatMessages,
          temperature,
          stream: true,
        })) {
          assistantMsg.content += chunk;
          setMessages([...newMessages, { ...assistantMsg }]);
        }
      } else {
        const start = Date.now();
        const response = await api.chat({
          model,
          messages: chatMessages,
          temperature,
        });
        const latency = Date.now() - start;

        const assistantMsg: ConversationMessage = {
          role: "assistant",
          content: response.choices[0]?.message.content || "",
          provider: response.provider,
          keyId: response.key_id,
          cached: response.cached,
          latencyMs: latency,
          tokens: response.usage?.total_tokens,
          requestId: response.request_id,
        };
        setMessages([...newMessages, assistantMsg]);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3rem)]">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Playground</h1>
        <button
          onClick={() => setMessages([])}
          className="text-sm text-gray-500 hover:text-gray-700"
        >
          Clear chat
        </button>
      </div>

      {/* Settings bar */}
      <div className="flex flex-wrap items-center gap-4 mb-4 p-3 bg-white rounded-lg shadow">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Model</label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="border rounded px-3 py-1.5 text-sm bg-white"
          >
            {MODELS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Temperature: {temperature}</label>
          <input
            type="range"
            min="0"
            max="2"
            step="0.1"
            value={temperature}
            onChange={(e) => setTemperature(parseFloat(e.target.value))}
            className="w-32"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="stream"
            checked={stream}
            onChange={(e) => setStream(e.target.checked)}
          />
          <label htmlFor="stream" className="text-sm">Stream</label>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto bg-white rounded-lg shadow p-4 mb-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-400 mt-20">
            <p className="text-lg">Send a message to get started</p>
            <p className="text-sm mt-2">Your request will be routed through the LLM Gateway</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[75%] rounded-lg px-4 py-3 ${
                msg.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-800"
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>
              {msg.role === "assistant" && (msg.provider || msg.cached) && (
                <div className="mt-2 pt-2 border-t border-gray-200 text-xs text-gray-500 flex flex-wrap gap-3">
                  {msg.provider && <span>Provider: <strong>{msg.provider}</strong></span>}
                  {msg.keyId && <span>Key: {msg.keyId}</span>}
                  {msg.latencyMs != null && <span>{msg.latencyMs}ms</span>}
                  {msg.tokens != null && <span>{msg.tokens} tokens</span>}
                  {msg.cached && <span className="text-green-600 font-medium">Cached</span>}
                  {msg.requestId && <span className="font-mono">{msg.requestId}</span>}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-100 rounded-lg px-4 py-3 text-gray-500">
              Thinking...
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-2 px-3 py-2 bg-red-50 text-red-600 rounded text-sm">{error}</div>
      )}

      {/* Input */}
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
          placeholder="Type a message..."
          className="flex-1 border rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={loading}
        />
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Send
        </button>
      </div>
    </div>
  );
}
