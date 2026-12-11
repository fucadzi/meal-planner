"use client";

import { useActionState } from "react";
import { lv } from "@/messages/lv";
import { sendMagicLink, type LoginState } from "./actions";

const initial: LoginState = { status: "idle" };

export default function LoginPage() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">{lv.login.title}</h1>
      <form action={action} className="flex flex-col gap-3">
        <input
          name="email"
          type="email"
          required
          placeholder={lv.login.email}
          className="rounded border px-3 py-2"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-black px-3 py-2 text-white disabled:opacity-50"
        >
          {lv.login.send}
        </button>
      </form>
      {state.status === "sent" && <p>{lv.login.sent}</p>}
      {state.status === "error" && (
        <p className="text-red-600">{state.message ?? lv.login.error}</p>
      )}
    </main>
  );
}
