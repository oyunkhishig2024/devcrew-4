import { redirect } from "next/navigation";
import { CheckIcon } from "lucide-react";
import { Brand } from "@/components/brand";
import { getCurrentUser } from "@/lib/session";

const highlights = [
  "Sign in with Google, GitHub or email",
  "Sessions kept in secure, HTTP-only cookies",
  "One account across your whole workspace",
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  // If the auth service is unreachable, still show the form rather than an error page.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect("/workspaces");

  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-panel p-12 text-panel-foreground lg:flex">
        <div aria-hidden className="pointer-events-none absolute -top-40 -left-40 size-[32rem] rounded-full bg-brand/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-40 -bottom-40 size-[32rem] rounded-full bg-brand-secondary/20 blur-3xl" />
        <div className="relative">
          <Brand />
        </div>
        <div className="relative flex max-w-md flex-col gap-8">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">
            Your crew, your code, one place.
          </h2>
          <ul className="flex flex-col gap-4 text-panel-foreground/80">
            {highlights.map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="flex size-5 items-center justify-center rounded-full bg-panel-foreground/10">
                  <CheckIcon className="size-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-panel-foreground/50">© {new Date().getFullYear()} DevCrew</p>
      </aside>

      <section className="flex flex-col items-center justify-center gap-10 p-6 sm:p-12">
        <div className="lg:hidden">
          <Brand />
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </section>
    </main>
  );
}
