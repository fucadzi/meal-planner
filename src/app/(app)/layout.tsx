import Link from "next/link";
import { lv } from "@/messages/lv";
import { signOut } from "./actions";

// Every page here reads the user session, which can't be prerendered. Opt out of the
// instant-navigation validation warnings instead of logging one per route.
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const link = "rounded px-2 py-1 hover:bg-zinc-100";
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4">
      <header className="flex flex-wrap items-center gap-2 border-b pb-3">
        <Link href="/" className="mr-2 font-semibold">
          {lv.appName}
        </Link>
        <nav className="flex flex-wrap gap-1 text-sm">
          <Link href="/plans" className={link}>
            {lv.nav.plans}
          </Link>
          <Link href="/recipes" className={link}>
            {lv.nav.recipes}
          </Link>
          <Link href="/ingredients" className={link}>
            {lv.nav.ingredients}
          </Link>
          <Link href="/pantry" className={link}>
            {lv.nav.pantry}
          </Link>
        </nav>
        <form action={signOut} className="ml-auto">
          <button type="submit" className={`${link} text-sm`}>
            {lv.nav.signOut}
          </button>
        </form>
      </header>
      <main className="flex flex-1 flex-col gap-4">{children}</main>
      <footer className="flex h-[50px] shrink-0 items-center justify-center border-t text-sm text-zinc-500">
        {lv.appName}
      </footer>
    </div>
  );
}
