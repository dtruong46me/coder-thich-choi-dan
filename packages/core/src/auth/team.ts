import { randomUUID } from "node:crypto";
import { one, query, transaction, type Queryable } from "../db";
import { env } from "../env";
import type { TeamMember, TeamRole } from "../types";
import { badRequest, conflict, email, HttpError, notFound, oneOf, str } from "../validate";
import { PERMISSIONS } from "./roles";

const EFFECTIVE_OWNER = "COALESCE(email, NULLIF($1, ''))";

export async function getOwnerEmail() {
  return (await one<{ email: string | null }>(
    `SELECT ${EFFECTIVE_OWNER} AS email FROM team_owner WHERE singleton`,
    [env.ownerEmail],
  ))?.email ?? null;
}

function withOwner<T>(actor: string, work: (owner: string, db: Queryable) => Promise<T>) {
  return transaction(async (db) => {
    const owner = await one<{ email: string | null }>(
      `SELECT ${EFFECTIVE_OWNER} AS email FROM team_owner WHERE singleton FOR UPDATE`,
      [env.ownerEmail],
      db,
    );
    if (owner?.email !== actor) throw new HttpError(403, "Only the current Owner can perform this action.");
    return work(actor, db);
  });
}

type RoleRow = { owner_email: string | null; id: string | null; name: string | null; permissions: TeamRole["permissions"] | null };

function resolveRole(address: string, access: RoleRow | undefined): TeamRole | null {
  if (access?.owner_email === address) {
    return { id: "owner", name: "Owner", permissions: PERMISSIONS.map(({ id }) => id) };
  }
  return access?.id && access.name && access.permissions
    ? { id: access.id, name: access.name, permissions: access.permissions }
    : null;
}

export async function getTeamRole(address: string): Promise<TeamRole | null> {
  const normalized = address.trim().toLowerCase();
  const access = await one<RoleRow>(
    `SELECT COALESCE(o.email, NULLIF($2, '')) AS owner_email, r.id, r.name, r.permissions
     FROM team_owner o
     LEFT JOIN team_members m ON m.email = $1
     LEFT JOIN team_roles r ON r.id = m.role
     WHERE o.singleton`,
    [normalized, env.ownerEmail],
  );
  return resolveRole(normalized, access);
}

/** An unexpired session and its member's current role, in one round trip. */
export async function getSessionRole(sessionId: string) {
  const row = await one<RoleRow & { email: string; user_name: string; picture: string }>(
    `SELECT s.email, s.name AS user_name, s.picture,
            COALESCE(o.email, NULLIF($2, '')) AS owner_email, r.id, r.name, r.permissions
     FROM sessions s
     JOIN team_owner o ON o.singleton
     LEFT JOIN team_members m ON m.email = lower(btrim(s.email))
     LEFT JOIN team_roles r ON r.id = m.role
     WHERE s.id = $1 AND s.expires_at > now()`,
    [sessionId, env.ownerEmail],
  );
  const role = row && resolveRole(row.email.trim().toLowerCase(), row);
  return role ? { user: { email: row.email, name: row.user_name, picture: row.picture }, role } : null;
}

export const listTeamRoles = () => query<TeamRole>("SELECT id, name, permissions FROM team_roles ORDER BY name");

export async function saveTeamRole(actor: string, id: string | null, nameInput: unknown, permissionInput: unknown) {
  const name = str(nameInput, "Role name", { max: 60, required: true });
  if (name.toLowerCase() === "owner") throw badRequest("Owner is reserved.");
  if (!Array.isArray(permissionInput) || permissionInput.length > PERMISSIONS.length) throw badRequest("Invalid permissions.");
  const permissions = [...new Set(permissionInput.map((value) => oneOf(value, PERMISSIONS.map(({ id }) => id), "Permission")))];
  try {
    return await withOwner(actor, async (_owner, db) => {
      const role = id === null
        ? await one<TeamRole>("INSERT INTO team_roles (id, name, permissions) VALUES ($1, $2, $3) RETURNING *", [randomUUID(), name, permissions], db)
        : await one<TeamRole>("UPDATE team_roles SET name = $2, permissions = $3 WHERE id = $1 RETURNING *", [id, name, permissions], db);
      if (!role) throw notFound("Role");
      return role;
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw conflict("A role with that name already exists.");
    throw error;
  }
}

export async function deleteTeamRole(actor: string, id: string) {
  try {
    await withOwner(actor, async (_owner, db) => {
      if (!(await one("DELETE FROM team_roles WHERE id = $1 RETURNING id", [id], db))) throw notFound("Role");
    });
  } catch (error) {
    if (["23001", "23503"].includes((error as { code?: string }).code ?? "")) {
      throw conflict("Reassign the members with this role first.");
    }
    throw error;
  }
  return { ok: true };
}

export async function listTeamMembers(): Promise<TeamMember[]> {
  return query<TeamMember>(
    `WITH owner AS (SELECT ${EFFECTIVE_OWNER} AS email FROM team_owner WHERE singleton)
     SELECT email, role FROM (
       SELECT email, 'owner' AS role FROM owner WHERE email IS NOT NULL
       UNION ALL
       SELECT m.email, m.role FROM team_members m WHERE NOT EXISTS (SELECT 1 FROM owner WHERE email = m.email)
     ) AS team
     ORDER BY (role = 'owner') DESC, email`,
    [env.ownerEmail],
  );
}

function memberEmail(input: unknown, owner: string) {
  const address = email(input, "Email").toLowerCase();
  if (address === owner) throw badRequest("Use Transfer ownership to change the current Owner.");
  return address;
}

export async function addTeamMember(actor: string, address: unknown, inputRole: unknown) {
  const role = str(inputRole, "Role", { max: 60, required: true });
  return withOwner(actor, async (owner, db) => {
    const normalized = memberEmail(address, owner);
    if (!(await one("SELECT id FROM team_roles WHERE id = $1", [role], db))) throw notFound("Role");
    const member = await one<TeamMember>(
      "INSERT INTO team_members (email, role) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING email, role",
      [normalized, role], db,
    );
    if (!member) throw conflict("This email already has access.");
    return member;
  });
}

export async function changeTeamRole(actor: string, address: unknown, inputRole: unknown) {
  const role = str(inputRole, "Role", { max: 60, required: true });
  return withOwner(actor, async (owner, db) => {
    const normalized = memberEmail(address, owner);
    if (!(await one("SELECT id FROM team_roles WHERE id = $1", [role], db))) throw notFound("Role");
    const member = await one<TeamMember>(
      "UPDATE team_members SET role = $2 WHERE email = $1 RETURNING email, role",
      [normalized, role], db,
    );
    if (!member) throw notFound("Team member");
    return member;
  });
}

export async function revokeTeamAccess(actor: string, address: unknown) {
  await withOwner(actor, async (owner, db) => {
    const normalized = memberEmail(address, owner);
    if (!(await one("DELETE FROM team_members WHERE email = $1 RETURNING email", [normalized], db))) {
      throw notFound("Team member");
    }
    await query("DELETE FROM sessions WHERE email = $1", [normalized], db);
  });
  return { ok: true };
}

export async function transferOwnership(actor: string, address: unknown, expectedRole: unknown) {
  const role = str(expectedRole, "Current role", { max: 60, required: true });
  return withOwner(actor, async (owner, db) => {
    const recipient = memberEmail(address, owner);
    const member = await one<TeamMember>("SELECT email, role FROM team_members WHERE email = $1", [recipient], db);
    if (!member) throw notFound("Team member");
    if (member.role !== role) throw conflict("This member’s role changed. Refresh and review the transfer again.");
    await query(
      "INSERT INTO team_members (email, role) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role",
      [owner, member.role], db,
    );
    await query("DELETE FROM team_members WHERE email = $1", [recipient], db);
    await query("UPDATE team_owner SET email = $1 WHERE singleton", [recipient], db);
    return { owner: recipient, previousOwnerRole: member.role };
  });
}
