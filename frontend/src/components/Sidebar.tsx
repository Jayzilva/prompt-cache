"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/playground", label: "Playground", icon: "💬" },
  { href: "/keys", label: "API Keys", icon: "🔑" },
  { href: "/requests", label: "Requests", icon: "📋" },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 bg-gray-900 text-white flex flex-col min-h-screen">
      <div className="p-4 border-b border-gray-700">
        <h1 className="text-lg font-bold">LLM Gateway</h1>
        <p className="text-xs text-gray-400 mt-1">v0.1.0 POC</p>
      </div>
      <nav className="flex-1 p-2">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm mb-1 transition-colors ${
              pathname === item.href
                ? "bg-blue-600 text-white"
                : "text-gray-300 hover:bg-gray-800 hover:text-white"
            }`}
          >
            <span>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="p-4 border-t border-gray-700 text-xs text-gray-500">
        <a href="http://localhost:8000/docs" target="_blank" rel="noopener noreferrer" className="hover:text-gray-300">
          API Docs (Swagger)
        </a>
      </div>
    </aside>
  );
}
