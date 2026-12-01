import { BottomNav } from "@/components/BottomNav";
import { SetupNotice } from "@/components/SetupNotice";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main
        className="mx-auto max-w-xl px-4 pb-28"
        style={{ "--main-pt": "calc(env(safe-area-inset-top) + 1.25rem)", paddingTop: "var(--main-pt)" } as React.CSSProperties}
      >
        {hasSupabaseEnv() ? children : <SetupNotice />}
      </main>
      <BottomNav />
    </>
  );
}
