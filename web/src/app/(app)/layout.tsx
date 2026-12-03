import type { ReactNode } from "react";
import { Sidebar } from "@/components/shell/sidebar";

/** App shell: fixed sidebar on the left, page content (with its own `PageHeader`) on the right. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <div className="flex w-full flex-col gap-4 px-6 py-5">{children}</div>
      </main>
    </div>
  );
}
