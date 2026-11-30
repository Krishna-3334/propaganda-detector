import { useMutation, useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useState } from "react";
import { Button, Input, KeyValue, Notice, Panel } from "../../components/ui/primitives";
import { api, errorMessage } from "../../lib/api";
import { fmt } from "../../lib/util";
import { useAuth } from "../auth/AuthContext";

export default function ProfilePage() {
  const { user, setUser, signOut } = useAuth();
  const overview = useQuery({ queryKey: ["overview"], queryFn: api.overview });
  const [form, setForm] = useState({ full_name: user?.full_name ?? "", organisation: user?.organisation ?? "", job_title: user?.job_title ?? "" });
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [pwError, setPwError] = useState<string | null>(null);
  const save = useMutation({ mutationFn: () => api.updateMe(form), onSuccess: setUser });
  const change = useMutation({ mutationFn: () => api.changePassword(pw), onSuccess: () => setPw({ current_password: "", new_password: "" }) });
  if (!user) return null;

  const dirty = form.full_name !== user.full_name || form.organisation !== user.organisation || form.job_title !== user.job_title;
  const onSave = (e: FormEvent) => { e.preventDefault(); if (form.full_name.trim()) save.mutate(); };
  const onChange = (e: FormEvent) => {
    e.preventDefault();
    change.reset();
    if (pw.new_password.length < 10) { setPwError("Use at least 10 characters."); return; }
    setPwError(null);
    change.mutate();
  };
  const c = overview.data?.counts;

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <header className="flex flex-col gap-6 md:flex-row md:items-center md:gap-16">
        <div className="grid size-24 shrink-0 place-items-center rounded-full border border-bronze-500 bg-bronze-900 font-serif text-5xl text-bronze-300 md:size-44 md:text-8xl" aria-hidden>{user.full_name.trim().charAt(0).toUpperCase()}</div>
        <div className="min-w-0">
          <p className="label-caps text-bronze-300">Profile</p>
          <h1 className="display-xl mt-4 break-words">{user.full_name}</h1>
          <p className="body-l mt-4 text-bone-200">{[user.job_title, user.organisation].filter(Boolean).join(" · ") || user.email}</p>
        </div>
      </header>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16">
        <div className="flex min-w-0 flex-col gap-12 md:gap-16">
          <Panel title="Account">
            <form onSubmit={onSave} className="flex flex-col gap-8">
              <div className="grid gap-6 md:grid-cols-2 md:gap-8">
                <Input label="Full name" name="full_name" autoComplete="name" value={form.full_name} maxLength={120} error={!form.full_name.trim() ? "Enter your name." : undefined}
                  onChange={(e) => { save.reset(); setForm((f) => ({ ...f, full_name: e.target.value })); }} />
                <Input label="Work email" name="email" value={user.email} disabled hint="The sign-in email cannot be changed here." />
                <Input label="Role" name="job_title" autoComplete="organization-title" value={form.job_title} maxLength={120} placeholder="Research analyst" onChange={(e) => { save.reset(); setForm((f) => ({ ...f, job_title: e.target.value })); }} />
                <Input label="Organisation" name="organisation" autoComplete="organization" value={form.organisation} maxLength={160} onChange={(e) => { save.reset(); setForm((f) => ({ ...f, organisation: e.target.value })); }} />
              </div>
              {save.isError && <Notice title="Could not save">{errorMessage(save.error)}</Notice>}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                <Button type="submit" arrow={false} loading={save.isPending} disabled={!dirty || !form.full_name.trim()} className="w-full sm:w-auto">Save changes</Button>
                {save.isSuccess && !dirty && <p role="status" className="label-caps-s text-sage-400">Saved</p>}
              </div>
            </form>
          </Panel>

          <Panel title="Password">
            <form onSubmit={onChange} className="flex flex-col gap-8">
              <div className="grid gap-6 md:grid-cols-2 md:gap-8">
                <Input label="Current password" name="current_password" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw((p) => ({ ...p, current_password: e.target.value }))} />
                <Input label="New password" name="new_password" type="password" autoComplete="new-password" value={pw.new_password} error={pwError ?? undefined} hint="At least 10 characters."
                  onChange={(e) => setPw((p) => ({ ...p, new_password: e.target.value }))} />
              </div>
              {change.isError && <Notice title="Could not change the password">{errorMessage(change.error)}</Notice>}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                <Button type="submit" variant="secondary" arrow={false} loading={change.isPending} disabled={!pw.current_password || !pw.new_password} className="w-full sm:w-auto">Change password</Button>
                {change.isSuccess && <p role="status" className="label-caps-s text-sage-400">Password changed</p>}
              </div>
            </form>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-12">
          <Panel title="Your workspace">
            <dl>
              <KeyValue k="Investigations" v={c ? fmt.int(c.analyses) : "—"} />
              <KeyValue k="Flagged" v={c ? fmt.int(c.flagged) : "—"} />
              <KeyValue k="Reports" v={c ? fmt.int(c.reports) : "—"} />
              <KeyValue k="Access" v={user.role === "admin" ? "Administrator" : "Analyst"} />
              <KeyValue k="Member since" v={fmt.date(user.created_at)} />
            </dl>
          </Panel>
          <Button variant="ghost" arrow={false} onClick={signOut} className="self-start">Sign out</Button>
        </div>
      </div>
    </div>
  );
}
