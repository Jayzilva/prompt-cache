"use client";

import { useEffect, useState } from "react";
import { api, DashboardSummary, SystemHealth } from "@/lib/api";
import StatCard from "@/components/StatCard";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const [s, h] = await Promise.all([api.dashboard(), api.health()]);
      setSummary(s);
      setHealth(h);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to connect to backend");
    }
  };

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, []);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto mt-20 text-center">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-red-700">Backend Not Connected</h2>
          <p className="text-red-600 mt-2">{error}</p>
          <p className="text-sm text-gray-500 mt-4">
            Start the backend: <code className="bg-gray-200 px-2 py-1 rounded">cd backend && uv run fastapi dev main.py</code>
          </p>
          <button onClick={refresh} className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!summary || !health) {
    return <div className="flex items-center justify-center h-64 text-gray-500">Loading...</div>;
  }

  const uptime = health.uptime_seconds;
  const uptimeStr =
    uptime > 3600
      ? `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`
      : `${Math.floor(uptime / 60)}m ${Math.floor(uptime % 60)}s`;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <div className="flex items-center gap-3">
          <span
            className={`inline-block w-3 h-3 rounded-full ${
              health.status === "healthy" ? "bg-green-500" : health.status === "degraded" ? "bg-yellow-500" : "bg-red-500"
            }`}
          />
          <span className="text-sm text-gray-600 capitalize">{health.status}</span>
          <span className="text-xs text-gray-400">Uptime: {uptimeStr}</span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Requests" value={summary.total_requests} color="blue" />
        <StatCard title="Active" value={summary.active_requests} color="green" />
        <StatCard
          title="Avg Latency"
          value={`${summary.avg_latency_ms.toFixed(0)}ms`}
          color="purple"
        />
        <StatCard
          title="Error Rate"
          value={`${(summary.error_rate * 100).toFixed(1)}%`}
          color={summary.error_rate > 0.1 ? "red" : "green"}
        />
      </div>

      {/* Providers and Cache */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Providers */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-3">Providers</h2>
          <div className="space-y-3">
            {summary.providers.map((p) => (
              <div key={p.provider} className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      p.status === "healthy" ? "bg-green-500" : "bg-red-500"
                    }`}
                  />
                  <span className="font-medium capitalize">{p.provider}</span>
                </div>
                <div className="text-sm text-gray-500">
                  {p.active_keys}/{p.total_keys} keys active
                  {p.error_rate > 0 && (
                    <span className="ml-2 text-red-500">{(p.error_rate * 100).toFixed(1)}% errors</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cache */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-3">Cache</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-500">Hit Rate</p>
              <p className="text-xl font-bold">{(summary.cache_hit_rate * 100).toFixed(1)}%</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Entries</p>
              <p className="text-xl font-bold">{health.cache.entries}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Hits</p>
              <p className="text-xl font-bold text-green-600">{health.cache.hit_count}</p>
            </div>
            <div>
              <p className="text-sm text-gray-500">Misses</p>
              <p className="text-xl font-bold text-gray-500">{health.cache.miss_count}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Requests */}
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="text-lg font-semibold mb-3">Recent Requests</h2>
        {summary.recent_requests.length === 0 ? (
          <p className="text-gray-500 text-sm">No requests yet. Try the Playground!</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="pb-2 pr-4">ID</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Provider</th>
                  <th className="pb-2 pr-4">Model</th>
                  <th className="pb-2 pr-4">Latency</th>
                  <th className="pb-2 pr-4">Tokens</th>
                  <th className="pb-2">Cached</th>
                </tr>
              </thead>
              <tbody>
                {summary.recent_requests.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-2 pr-4 font-mono text-xs">{r.id}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded text-xs ${
                          r.status === "completed"
                            ? "bg-green-100 text-green-700"
                            : r.status === "failed"
                            ? "bg-red-100 text-red-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2 pr-4 capitalize">{r.provider}</td>
                    <td className="py-2 pr-4 font-mono text-xs">{r.model}</td>
                    <td className="py-2 pr-4">{r.total_ms ? `${r.total_ms.toFixed(0)}ms` : "-"}</td>
                    <td className="py-2 pr-4">{r.prompt_tokens + r.completion_tokens || "-"}</td>
                    <td className="py-2">{r.cached ? "Yes" : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
