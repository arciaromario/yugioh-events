"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/Avatar";

/** Fixed top bar: brand on the left, the user's avatar (their profile) on the right. */
export function AppBar({ alias, avatarUrl }: { alias: string; avatarUrl: string | null }) {
  const pathname = usePathname();
  const onProfile = pathname.startsWith("/perfil") || pathname.startsWith("/admin/usuarios");

  return (
    <header
      className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-3 px-4">
        <Link href="/torneos" className="-ml-1 flex min-h-11 items-center gap-2 rounded-lg px-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={28} height={28} className="rounded-md" />
          <span className="font-display text-base font-bold">YGO Events</span>
        </Link>
        <Link
          href="/perfil"
          aria-label="Tu perfil"
          aria-current={onProfile ? "page" : undefined}
          className="-mr-1 flex size-11 items-center justify-center rounded-full"
        >
          <span className={`rounded-full ring-2 ring-offset-2 ring-offset-bg ${onProfile ? "ring-brand" : "ring-transparent"}`}>
            <Avatar alias={alias} url={avatarUrl} size={32} />
          </span>
        </Link>
      </div>
    </header>
  );
}
