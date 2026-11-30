import { useMutation } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Logo, Network } from "../../components/ui/brand";
import { Button, Input, Notice } from "../../components/ui/primitives";
import { api, errorMessage } from "../../lib/api";
import { useAuth } from "./AuthContext";

export default function AuthPage() {
  const { user, signIn } = useAuth();
  const [params, setParams] = useSearchParams();
  const mode = params.get("mode") === "register" ? "register" : "login";
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/app";
  const [form, setForm] = useState({ email: "", password: "", full_name: "", organisation: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = useMutation({
    mutationFn: () => (mode === "login" ? api.login({ email: form.email, password: form.password })
      : api.register({ email: form.email, password: form.password, full_name: form.full_name, organisation: form.organisation })),
    onSuccess: (t) => { signIn(t); navigate(from, { replace: true }); },
  });

  if (user) return <Navigate to={from} replace />;

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) er.email = "Enter a valid email address.";
    if (mode === "register") {
      if (!form.full_name.trim()) er.full_name = "Enter your name.";
      if (form.password.length < 10) er.password = "Use at least 10 characters.";
    } else if (!form.password) er.password = "Enter your password.";
    setErrors(er);
    if (!Object.keys(er).length) submit.mutate();
  };
  const switchMode = () => { submit.reset(); setErrors({}); setParams(mode === "login" ? { mode: "register" } : {}); };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-navy-900 p-5 md:min-h-[380px] md:p-12 lg:min-h-dvh lg:p-16">
        <div className="absolute inset-0 bg-[linear-gradient(200deg,var(--color-navy-800),var(--color-navy-900)_50%,var(--color-ink-950))]" />
        <div className="absolute top-1/2 left-1/2 size-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-bronze-400/20 blur-[140px]" />
        <Network seed={11} count={100} className="absolute top-1/2 left-1/2 w-[125%] max-w-none -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-b from-transparent to-ink-950/95" />
        <Link to="/" className="relative self-start"><Logo /></Link>
        <div className="relative">
          <p className="display-l">Read the wording.<br />Keep the judgement.</p>
          <p className="mt-6 max-w-[360px] text-bone-200">Sentence-level detection across fourteen named techniques.</p>
        </div>
      </aside>
      <main className="flex items-center justify-center border-graphite-700 px-5 py-14 md:px-12 lg:border-l">
        <form onSubmit={onSubmit} noValidate className="flex w-full max-w-[400px] flex-col gap-8">
          <div>
            <p className="label-caps text-bronze-300">{mode === "login" ? "Sign in" : "Request access"}</p>
            <h1 className="display-l mt-4">{mode === "login" ? "Welcome back." : "Create an account."}</h1>
          </div>
          {submit.isError ? <Notice title={mode === "login" ? "Could not sign in" : "Could not create the account"}>{errorMessage(submit.error)}</Notice> : null}
          <div className="flex flex-col gap-6">
            {mode === "register" && <Input label="Full name" name="full_name" autoComplete="name" value={form.full_name} onChange={set("full_name")} error={errors.full_name} />}
            <Input label="Work email" name="email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set("email")} error={errors.email} />
            {mode === "register" && <Input label="Organisation (optional)" name="organisation" autoComplete="organization" value={form.organisation} onChange={set("organisation")} />}
            <Input label="Password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={form.password}
              onChange={set("password")} error={errors.password} hint={mode === "register" ? "At least 10 characters." : undefined} />
          </div>
          <Button type="submit" full loading={submit.isPending}>{mode === "login" ? "Sign in" : "Create account"}</Button>
          <p className="text-[13px] text-bone-400">
            {mode === "login" ? "No account yet?" : "Already have an account?"}{" "}
            <button type="button" onClick={switchMode} className="min-h-11 text-bronze-300 underline-offset-4 hover:underline">{mode === "login" ? "Request access" : "Sign in"}</button>
          </p>
        </form>
      </main>
    </div>
  );
}
