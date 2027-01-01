import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, users } from "@/db";

export type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
  emailVerified?: boolean;
};

/** Creates or refreshes the local row for a user of the auth service. */
export async function saveUser(authUser: AuthUser) {
  const email = authUser.email.toLowerCase();
  const profile = {
    authId: authUser.id,
    email,
    name: authUser.name || null,
    image: authUser.image || null,
    emailVerified: authUser.emailVerified ?? false,
    updatedAt: new Date(),
    lastSignInAt: new Date(),
  };

  const [known] = await db
    .update(users)
    .set(profile)
    .where(eq(users.authId, authUser.id))
    .returning();
  if (known) return known;

  // A row with this email may already exist. Take it over only if nobody owns it
  // yet, or the auth service has verified that this person controls the address.
  const [saved] = await db
    .insert(users)
    .values(profile)
    .onConflictDoUpdate({
      target: users.email,
      set: profile,
      setWhere: profile.emailVerified ? undefined : sql`${users.authId} is null`,
    })
    .returning();

  if (!saved) throw new Error("This email is already linked to another account.");
  return saved;
}
