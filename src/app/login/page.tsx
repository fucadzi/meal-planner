import { login, signup } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Meal Planner</h1>
      {error && <p className="text-red-600">{error}</p>}
      {message && <p className="text-green-600">{message}</p>}
      <form className="flex flex-col gap-3">
        <input
          name="email"
          type="email"
          placeholder="Email"
          autoComplete="email"
          required
          className="rounded border px-3 py-2"
        />
        <input
          name="password"
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          minLength={6}
          required
          className="rounded border px-3 py-2"
        />
        <button
          formAction={login}
          className="rounded bg-foreground px-3 py-2 text-background"
        >
          Log in
        </button>
        <button formAction={signup} className="rounded border px-3 py-2">
          Sign up
        </button>
      </form>
    </main>
  );
}
