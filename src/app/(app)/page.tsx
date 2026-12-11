import Link from "next/link";
import { lv } from "@/messages/lv";

export default function Home() {
  const card = "rounded border p-4 hover:bg-zinc-50";
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Link href="/plans" className={card}>
        <h2 className="font-semibold">{lv.nav.plans}</h2>
      </Link>
      <Link href="/recipes" className={card}>
        <h2 className="font-semibold">{lv.nav.recipes}</h2>
      </Link>
      <Link href="/ingredients" className={card}>
        <h2 className="font-semibold">{lv.nav.ingredients}</h2>
      </Link>
    </div>
  );
}
