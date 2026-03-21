"use client";

import { useEffect, useState } from "react";
import { api, RequestRecord } from "@/lib/api";

const statusColors: Record<string, string> = {
  completed: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
  processing: "bg-blue-100 text-blue-700",
  streaming: "bg-blue-100 text-blue-700",
  queued: "bg-yellow-100 text-yellow-700",
  received: "bg-gray-100 text-gray-700",
};

export default function RequestsPage() {
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setRequests(await api.requests(100));
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load requests");
    }
  };

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, []);

  const selected = requests.find((r) => r.id === selectedId);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Request Explorer</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{requests.length} requests</span>
          <button onClick={refresh} className="text-sm text-blue-600 hover:text-blue-800">
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-600 rounded">{error}</div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500 text-xs uppercase">
                <th className="px-4 py-3">Request ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Latency</th>
                <th className="px-4 py-3">Tokens</th>
                <th className="px-4 py-3">Retries</th>
                <th className="px-4 py-3">Cached</th>
                <th className="px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedId(selectedId === r.id ? null : r.id)}
                  className={`border-t hover:bg-gray-50 cursor-pointer ${
                    selectedId === r.id ? "bg-blue-50" : ""
                  }`}
                >
                  <td className="px-4 py-2.5 font-mono text-xs">{r.id}</td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-xs ${statusColors[r.status] || ""}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 capitalize">{r.provider}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{r.model}</td>
                  <td className="px-4 py-2.5 capitalize">{r.priority}</td>
                  <td className="px-4 py-2.5">{r.total_ms ? `${r.total_ms.toFixed(0)}ms` : "-"}</td>
                  <td className="px-4 py-2.5">{r.prompt_tokens + r.completion_tokens || "-"}</td>
                  <td className="px-4 py-2.5">{r.retries || "-"}</td>
                  <td className="px-4 py-2.5">{r.cached ? "Yes" : "-"}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-500">
                    {new Date(r.created_at).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail panel */}
      {selected && (
        <div className="mt-4 bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold mb-2">Request Details: {selected.id}</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-gray-500 text-xs">Status</p>
              <p className="capitalize">{selected.status}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Provider</p>
              <p className="capitalize">{selected.provider}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Model</p>
              <p className="font-mono">{selected.model}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Key ID</p>
              <p className="font-mono">{selected.key_id || "-"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">TTFT</p>
              <p>{selected.ttft_ms ? `${selected.ttft_ms.toFixed(0)}ms` : "-"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Total Latency</p>
              <p>{selected.total_ms ? `${selected.total_ms.toFixed(0)}ms` : "-"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Prompt Tokens</p>
              <p>{selected.prompt_tokens || "-"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Completion Tokens</p>
              <p>{selected.completion_tokens || "-"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Retries</p>
              <p>{selected.retries}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Cached</p>
              <p>{selected.cached ? "Yes" : "No"}</p>
            </div>
            <div>
              <p className="text-gray-500 text-xs">Created</p>
              <p>{new Date(selected.created_at).toLocaleString()}</p>
            </div>
            {selected.error && (
              <div className="col-span-2">
                <p className="text-gray-500 text-xs">Error</p>
                <p className="text-red-600">{selected.error}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
