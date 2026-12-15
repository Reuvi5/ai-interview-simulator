import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { rowsOf, withDb } from "./db";
import { roleForEmail, type Role } from "./roles";

/**
 * A1/A2: Google is the only way in, and any Google account may sign in.
 * The provider asks for openid, email and profile only - all non-sensitive
 * scopes, so the OAuth consent screen can be published without Google review.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: { params: { prompt: "select_account" } },
    }),
  ],
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/", error: "/" },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account && profile?.email) {
        const email = profile.email.toLowerCase();
        const rows = await rowsOf<{ id: string }[]>((s) => s`
              INSERT INTO accounts (google_sub, email, name, picture, role, last_signin_at)
              VALUES (${profile.sub ?? null}, ${email}, ${profile.name ?? null},
                      ${(profile as { picture?: string }).picture ?? null},
                      ${roleForEmail(email)}, now())
              ON CONFLICT (email) DO UPDATE SET
                google_sub     = COALESCE(accounts.google_sub, EXCLUDED.google_sub),
                name           = COALESCE(EXCLUDED.name, accounts.name),
                picture        = COALESCE(EXCLUDED.picture, accounts.picture),
                role           = EXCLUDED.role,
                last_signin_at = now()
              RETURNING id
            `);
        token.accountId = rows[0]?.id;
        token.email = email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { accountId?: string }).accountId = token.accountId as string | undefined;
      }
      return session;
    },
  },
});

export type SessionUser = {
  accountId: string;
  email: string;
  name: string;
  picture: string | null;
  role: Role;
  noticeAccepted: boolean;
};

/**
 * The signed-in user, with the role resolved from the current environment and
 * the recording-notice state read from the database, so both take effect
 * immediately rather than at next sign-in.
 */
export async function currentUser(): Promise<SessionUser | null> {
  // A deployment with a missing secret or database URL should show its sign-in
  // page and its setup checklist, not a stack trace.
  let email: string | undefined;
  try {
    const session = await auth();
    email = session?.user?.email?.toLowerCase();
  } catch {
    return null;
  }
  if (!email) return null;

  const rows = await rowsOf<{ id: string; email: string; name: string | null; picture: string | null; notice_accepted_at: string | null; }[]>((s) => s`SELECT id, email, name, picture, notice_accepted_at
        FROM accounts WHERE email = ${email} LIMIT 1`);
  const row = rows[0];
  if (!row) return null;

  return {
    accountId: row.id,
    email: row.email,
    name: row.name ?? row.email,
    picture: row.picture,
    role: roleForEmail(row.email),
    noticeAccepted: row.notice_accepted_at !== null,
  };
}
