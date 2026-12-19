import type { Metadata } from "next";
import { cookies } from "next/headers";
import { RoleDashboard, type DashboardIdentity } from "@/components/role-dashboard";
import type { Account, Organization } from "@/lib/identity-client";

export const metadata:Metadata={title:"Dashboard | Orquestra",robots:{index:false,follow:false}};
export const dynamic = "force-dynamic";

// SSR reads the existing HttpOnly access cookie on every request. Only the
// minimum display data reaches the client, never a token. Expired cookies can
// still be refreshed by the existing same-origin client session API.
async function initialIdentity(): Promise<DashboardIdentity | undefined> {
  const token = (await cookies()).get("orq_identity_page_access")?.value;
  if (!token || token.length > 2048 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return;
  try {
    const read = (path: "users/me" | "organizations") => fetch("http://127.0.0.1:4000/api/v1/" + path, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const [me, orgs] = await Promise.all([read("users/me"), read("organizations")]);
    if (!me.ok || !orgs.ok) return;
    const account = await me.json() as Account;
    const list = await orgs.json() as Organization[];
    if (!account?.id || typeof account.name !== "string" ||
      !["Admin", "Visitor"].includes(account.platformRole) || !Array.isArray(list)) return;
    return {
      account: {id:account.id,name:account.name,platformRole:account.platformRole},
      organizations: list.map(o => ({id:o.id,name:o.name,createdAt:o.createdAt,role:o.role})),
    };
  } catch {
    return;
  }
}

export default async function DashboardPage(){
  return <RoleDashboard identityAtRender={await initialIdentity()}/>;
}
