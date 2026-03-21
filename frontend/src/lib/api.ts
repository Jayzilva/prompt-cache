const API_BASE = "http://localhost:8000";

export async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || res.statusText);
  }
  return res.json();
}

export interface ChatMessage {
  role: string;
  content: string;
}

export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  priority?: string;
}

export interface ChatResponse {
  id: string;
  model: string;
  choices: { index: number; message: ChatMessage; finish_reason: string }[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  provider: string;
  key_id: string;
  cached: boolean;
  request_id: string;
}

export interface ApiKeyInfo {
  id: string;
  provider: string;
  masked_key: string;
  health: string;
  rpm_used: number;
  rpm_limit: number;
  tpm_used: number;
  tpm_limit: number;
  total_requests: number;
  total_errors: number;
  error_rate: number;
  last_used: string | null;
  cooldown_until: string | null;
}

export interface RequestRecord {
  id: string;
  status: string;
  provider: string;
  model: string;
  key_id: string;
  priority: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  ttft_ms: number | null;
  total_ms: number | null;
  prompt_tokens: number;
  completion_tokens: number;
  retries: number;
  error: string | null;
  cached: boolean;
}

export interface ProviderHealth {
  provider: string;
  status: string;
  active_keys: number;
  total_keys: number;
  circuit_state: string;
  error_rate: number;
  avg_latency_ms: number;
}

export interface QueueStats {
  depth: number;
  processing: number;
  completed: number;
  failed: number;
  throughput_rpm: number;
  by_priority: Record<string, number>;
}

export interface CacheStats {
  entries: number;
  hit_count: number;
  miss_count: number;
  hit_rate: number;
  max_size: number;
}

export interface DashboardSummary {
  total_requests: number;
  active_requests: number;
  avg_latency_ms: number;
  error_rate: number;
  cache_hit_rate: number;
  providers: ProviderHealth[];
  queue: QueueStats;
  recent_requests: RequestRecord[];
}

export interface SystemHealth {
  status: string;
  uptime_seconds: number;
  providers: ProviderHealth[];
  queue: QueueStats;
  cache: CacheStats;
}

// API functions
export const api = {
  health: () => fetchApi<SystemHealth>("/health"),
  dashboard: () => fetchApi<DashboardSummary>("/v1/dashboard"),
  keys: () => fetchApi<ApiKeyInfo[]>("/v1/keys"),
  requests: (limit = 50) => fetchApi<RequestRecord[]>(`/v1/requests?limit=${limit}`),
  queueStats: () => fetchApi<QueueStats>("/v1/queue/stats"),
  cacheStats: () => fetchApi<CacheStats>("/v1/cache/stats"),
  flushCache: () => fetchApi<{ message: string }>("/v1/cache", { method: "DELETE" }),
  chat: (request: ChatRequest) =>
    fetchApi<ChatResponse>("/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify(request),
    }),
  chatStream: async function* (request: ChatRequest): AsyncGenerator<string> {
    const res = await fetch(`${API_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, stream: true }),
    });
    if (!res.ok) throw new Error("Stream request failed");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data: ") && line !== "data: [DONE]") {
          try {
            const data = JSON.parse(line.slice(6));
            const content = data.choices?.[0]?.delta?.content;
            if (content) yield content;
          } catch {
            // skip malformed chunks
          }
        }
      }
    }
  },
};
