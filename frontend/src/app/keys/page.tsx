"use client";

import { useEffect, useState } from "react";
import { api, ApiKeyInfo } from "@/lib/api";

const healthColors: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  rate_limited: "bg-yellow-100 text-yellow-700",
  degraded: "bg-orange-100 text-orange-700",
  disabled: "bg-red-100 text-red-700",
};

export default function KeysPage() {
  const [keys, setKeys] = useState<ApiKeyInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setKeys(await api.keys());
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load keys");
    }
  };

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">API Key Pool</h1>
        <button onClick={refresh} className="text-sm text-blue-600 hover:text-blue-800">
          Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-600 rounded">{error}</div>
      )}

      <div className="grid gap-4">
        {keys.map((k) => {
          const rpmPct = k.rpm_limit > 0 ? (k.rpm_used / k.rpm_limit) * 100 : 0;
          const tpmPct = k.tpm_limit > 0 ? (k.tpm_used / k.tpm_limit) * 100 : 0;

          return (
            <div key={k.id} className="bg-white rounded-lg shadow p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded">{k.id}</span>
                  <span className="font-semibold capitalize">{k.provider}</span>
                  <span className="font-mono text-gray-500">{k.masked_key}</span>
                </div>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${healthColors[k.health] || "bg-gray-100"}`}>
                  {k.health.replace("_", " ")}
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-gray-500 text-xs">RPM Usage</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${rpmPct > 80 ? "bg-red-500" : rpmPct > 50 ? "bg-yellow-500" : "bg-green-500"}`}
                        style={{ width: `${Math.min(rpmPct, 100)}%` }}
                      />
                    </div>
                    <span className="text-xs">{k.rpm_used}/{k.rpm_limit}</span>
                  </div>
                </div>
                <div>
                  <p className="text-gray-500 text-xs">TPM Usage</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${tpmPct > 80 ? "bg-red-500" : tpmPct > 50 ? "bg-yellow-500" : "bg-green-500"}`}
                        style={{ width: `${Math.min(tpmPct, 100)}%` }}
                      />
                    </div>
                    <span className="text-xs">{k.tpm_used}/{k.tpm_limit}</span>
                  </div>
                </div>
                <div>
                  <p className="text-gray-500 text-xs">Requests</p>
                  <p className="font-medium">{k.total_requests}</p>
                </div>
                <div>
                  <p className="text-gray-500 text-xs">Error Rate</p>
                  <p className={`font-medium ${k.error_rate > 0.1 ? "text-red-600" : ""}`}>
                    {(k.error_rate * 100).toFixed(1)}%
                  </p>
                </div>
              </div>

              {k.cooldown_until && (
                <p className="mt-2 text-xs text-yellow-600">
                  Cooldown until: {new Date(k.cooldown_until).toLocaleTimeString()}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
