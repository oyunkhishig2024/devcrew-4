import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { authService, getSessionToken } from "@/lib/auth-service";
import { saveUser } from "@/lib/users";

/** The signed-in user, verified with the auth service, or null. */
export const getCurrentUser = cache(async () => {
  const token = await getSessionToken();
  if (!token) return null;
  const { data, error } = await authService(token).getSession();
  if (error) throw new Error("Could not reach the authentication service.");
  return data?.user ?? null;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

/** The signed-in user's row in our database. Use its `id` for foreign keys. */
export const requireLocalUser = cache(async () => {
  const authUser = await requireUser();
  const [known] = await db.select().from(users).where(eq(users.authId, authUser.id));
  return known ?? saveUser(authUser);
});
