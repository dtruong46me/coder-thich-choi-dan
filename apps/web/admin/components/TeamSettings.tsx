"use client";

import { useEffect, useRef, useState } from "react";
import { PERMISSIONS } from "@ctcd/core/auth/roles";
import type { TeamMember, TeamRole } from "@ctcd/core/types";
import { useFeedback } from "@ctcd/ui/feedback";
import { Icon } from "@ctcd/ui/Icon";
import { api } from "@/admin/lib/client";

function RoleOptions({ roles }: { roles: TeamRole[] }) {
  return roles.map(({ id, name }) => <option key={id} value={id}>{name}</option>);
}

export function TeamSettings({ initial, initialRoles, loginUrl, onOwnershipTransferred }: {
  initial: TeamMember[];
  initialRoles: TeamRole[];
  loginUrl: string;
  onOwnershipTransferred: () => void;
}) {
  const [members, setMembers] = useState(initial);
  const [roles, setRoles] = useState(initialRoles);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(initialRoles.find((item) => item.id === "member")?.id ?? "");
  const [draft, setDraft] = useState<TeamRole | null>(null);
  const [roleError, setRoleError] = useState("");
  const roleDialog = useRef<HTMLDialogElement>(null);
  const roleDialogOpen = draft !== null;
  const [busy, setBusy] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const { toast, confirm } = useFeedback();
  const selected = roles.find(({ id }) => id === role);
  const candidates = members.filter((member) => member.role !== "owner");
  const recipient = candidates.find((member) => member.email === recipientEmail);
  const recipientRole = roles.find(({ id }) => id === recipient?.role);

  useEffect(() => {
    const dialog = roleDialog.current;
    if (!dialog) return;
    if (roleDialogOpen && !dialog.open) dialog.showModal();
    if (!roleDialogOpen && dialog.open) dialog.close();
  }, [roleDialogOpen]);

  const save = async (work: () => Promise<void>, onError = (message: string) => toast(message, "bad")) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openRole = (role: TeamRole) => {
    setRoleError("");
    setDraft(role);
  };

  const saveRole = () => {
    if (!draft) return;
    setRoleError("");
    void save(async () => {
      const saved = await api<TeamRole>("/team/roles", draft.id ? "PATCH" : "POST", draft);
      setRoles((current) => draft.id ? current.map((role) => role.id === saved.id ? saved : role) : [...current, saved]);
      setDraft(null);
      toast(draft.id ? "Role updated" : "Role created");
    }, setRoleError);
  };

  return (
    <>
      <form className="team-add" onSubmit={(event) => {
        event.preventDefault();
        void save(async () => {
          const member = await api<TeamMember>("/team", "POST", { email, role });
          setMembers((current) => [...current, member]);
          setEmail("");
          toast("Access granted");
        });
      }}>
        <label className="field">
          <span className="label">Google account email</span>
          <input type="email" className="input" placeholder="name@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          <span className="label">Role</span>
          <select className="input" value={selected ? role : ""} onChange={(event) => setRole(event.target.value)} required>
            <option value="">Choose a role</option><RoleOptions roles={roles} />
          </select>
        </label>
        <button type="submit" className="btn btn--primary" disabled={busy || !selected}><Icon name="plus" size={15} /> Add member</button>
      </form>
      <p className="hint">Share the <a className="accent" href={loginUrl} target="_blank" rel="noopener">sign-in link</a> after adding a member.</p>
      <ul className="team-list">
        {members.map((member) => (
          <li key={member.email}>
            <span className="team-member__identity">
              <b>{member.email}</b>
              {member.role === "owner" && <small>Full access, including team and role management.</small>}
            </span>
            {member.role === "owner" ? <span className="badge badge--ok">Owner</span> : (
              <div className="row team-member__actions">
                <select className="input" value={member.role} disabled={busy} aria-label={`Role for ${member.email}`} onChange={(event) => {
                  const nextRole = event.target.value;
                  void save(async () => {
                    const updated = await api<TeamMember>("/team", "PATCH", { email: member.email, role: nextRole });
                    setMembers((current) => current.map((item) => item.email === updated.email ? updated : item));
                    toast("Role updated");
                  });
                }}><RoleOptions roles={roles} /></select>
                <button type="button" className="icon-btn icon-btn--ghost" title="Revoke access" aria-label={`Revoke access for ${member.email}`} disabled={busy} onClick={async () => {
                  if (!(await confirm({ title: `Revoke access for ${member.email}?`, body: "Their active sessions will end. Their posts stay in the workspace.", confirmLabel: "Revoke access", danger: true }))) return;
                  await save(async () => {
                    await api("/team", "DELETE", { email: member.email });
                    setMembers((current) => current.filter((item) => item.email !== member.email));
                    toast("Access revoked");
                  });
                }}><Icon name="trash" size={16} /></button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <section className="team-roles" aria-labelledby="team-ownership">
        <h2 id="team-ownership">Transfer ownership</h2>
        {candidates.length > 0 ? (
          <form className="team-transfer" onSubmit={async (event) => {
            event.preventDefault();
            if (!recipient || !recipientRole) return;
            const confirmed = await confirm({
              title: `Make ${recipient.email} the Owner?`,
              body: `They will be able to manage all content, roles and members. Your account will switch to ${recipientRole.name}. Only the new Owner can transfer ownership back.`,
              confirmLabel: "Transfer ownership",
              danger: true,
            });
            if (!confirmed) return;
            await save(async () => {
              await api("/team/owner", "POST", { email: recipient.email, expectedRole: recipient.role });
              toast("Ownership transferred");
              onOwnershipTransferred();
            });
          }}>
            <label className="field">
              <span className="label">New Owner</span>
              <select className="input" value={recipient ? recipientEmail : ""} onChange={(event) => setRecipientEmail(event.target.value)} required disabled={busy}>
                <option value="">Choose a team member</option>
                {candidates.map(({ email }) => <option key={email} value={email}>{email}</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn--sm btn--danger" disabled={busy || !recipientRole}>Transfer ownership</button>
            {recipientRole && <p className="hint">Your account will take their current role, <b>{recipientRole.name}</b>.</p>}
          </form>
        ) : <p className="hint">Add the other Google account as a team member to make it eligible for ownership.</p>}
      </section>
      <section className="team-roles" aria-labelledby="team-roles">
        <div className="panel__head">
          <h2 id="team-roles">Roles and permissions</h2>
          <button type="button" className="btn btn--sm" disabled={busy} onClick={() => openRole({ id: "", name: "", permissions: [] })}>
            <Icon name="plus" size={15} /> New role
          </button>
        </div>
        <p className="hint">Changes apply to every member assigned to the role.</p>
        <ul className="team-list">
          {roles.map((item) => (
            <li className="team-role-row" key={item.id}>
              <span className="team-member__identity">
                <b>{item.name}</b>
                <small>{PERMISSIONS.filter(({ id }) => item.permissions.includes(id)).map(({ label }) => label).join(" · ") || "Account access only"}</small>
              </span>
              <div className="row team-member__actions">
                <button type="button" className="btn btn--sm" disabled={busy} onClick={() => openRole(item)}>Edit permissions</button>
                <button type="button" className="icon-btn icon-btn--ghost" title="Delete role" aria-label={`Delete role ${item.name}`} disabled={busy} onClick={async () => {
                  if (!(await confirm({ title: `Delete “${item.name}”?`, body: "Reassign any members with this role before deleting it.", confirmLabel: "Delete role", danger: true }))) return;
                  await save(async () => {
                    await api("/team/roles", "DELETE", { id: item.id });
                    setRoles((current) => current.filter(({ id }) => id !== item.id));
                    toast("Role deleted");
                  });
                }}><Icon name="trash" size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <dialog
        ref={roleDialog}
        className="dialog team-role-dialog"
        aria-labelledby="role-dialog-title"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => { if (!roleDialog.current?.open) setDraft(null); }}
      >
        {draft && <RoleForm role={draft} busy={busy} error={roleError} update={setDraft} cancel={() => setDraft(null)} onSave={saveRole} />}
      </dialog>
    </>
  );
}

function RoleForm({ role, busy, error, update, cancel, onSave }: {
  role: TeamRole;
  busy: boolean;
  error: string;
  update: (role: TeamRole) => void;
  cancel: () => void;
  onSave: () => void;
}) {
  return (
    <form className="team-role-form" onSubmit={(event) => { event.preventDefault(); onSave(); }}>
      <div className="dialog__body">
        <h2 className="dialog__title" id="role-dialog-title">{role.id ? "Edit permissions" : "New role"}</h2>
        <label className="field">
          <span className="label">Role name</span>
          <input className="input" value={role.name} placeholder="Premium reader" maxLength={60} required disabled={busy} onChange={(event) => update({ ...role, name: event.target.value })} />
        </label>
        <fieldset className="team-permissions" disabled={busy}>
          <legend className="label">Permissions</legend>
          {PERMISSIONS.map(({ id, label, detail }) => (
            <label key={id} className="check">
              <input type="checkbox" checked={role.permissions.includes(id)} onChange={(event) => update({
                ...role,
                permissions: event.target.checked ? [...role.permissions, id] : role.permissions.filter((permission) => permission !== id),
              })} />
              <span>{label}<small>{detail}</small></span>
            </label>
          ))}
        </fieldset>
        {error && <p className="notice notice--bad" role="alert">{error}</p>}
      </div>
      <div className="dialog__foot">
        <button type="button" className="btn btn--sm" onClick={cancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn--sm btn--primary" disabled={busy}>{role.id ? "Save role" : "Create role"}</button>
      </div>
    </form>
  );
}
