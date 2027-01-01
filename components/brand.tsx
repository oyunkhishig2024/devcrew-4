import Link from "next/link";
import { UsersRoundIcon } from "lucide-react";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-brand-foreground">
        <UsersRoundIcon className="size-4" />
      </span>
      DevCrew
    </Link>
  );
}
