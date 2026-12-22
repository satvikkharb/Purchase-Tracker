"use client";

import { useActionState } from "react";
import { login } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <div className="mx-auto mt-24 max-w-sm">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">🛒 Purchase Tracker</h1>
      <p className="mb-6 text-sm text-muted">Enter your password to continue.</p>
      <form action={action} className="card space-y-3 p-5">
        <input name="password" type="password" autoFocus required placeholder="Password" className="input" />
        {state?.error && <p className="text-sm text-bad">{state.error}</p>}
        <button className="btn btn-primary w-full" disabled={pending}>
          {pending ? "Checking…" : "Log in"}
        </button>
      </form>
    </div>
  );
}
