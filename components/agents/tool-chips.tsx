import { AGENT_TOOLS } from "@/lib/agents";

export function ToolChips() {
  return (
    <ul aria-label="Sandbox tools" className="flex flex-wrap gap-1.5">
      {AGENT_TOOLS.map((tool) => (
        <li key={tool} className="rounded-full bg-(--tone)/12 px-2 py-0.5 text-xs font-medium">
          {tool}
        </li>
      ))}
    </ul>
  );
}
