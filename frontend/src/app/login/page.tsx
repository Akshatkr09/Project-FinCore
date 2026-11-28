"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const API =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@fincore.local");
  const [password, setPassword] = useState("DemoPassword123!");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("Signing in...");

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message ?? "Sign-in failed");
      }

      sessionStorage.setItem("fincore_access_token", data.accessToken);
      setMessage("Login successful. Opening your dashboard...");

      router.replace("/dashboard");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to sign in"
      );
      setBusy(false);
    }
  }

  return (
    <main className="shell" style={{ maxWidth: 520 }}>
      <a href="/">← FinCore</a>

      <section className="panel" style={{ marginTop: 48 }}>
        <h2>Sign in</h2>
        <p className="muted">
          Use the seeded demo customer account for local evaluation.
        </p>

        <form onSubmit={submit}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit" disabled={busy}>
            {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="muted" role="status">{message}</p>
      </section>
    </main>
  );
}
