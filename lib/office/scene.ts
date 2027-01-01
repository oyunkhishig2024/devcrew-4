import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { AGENT_KEYS } from "@/lib/agents";
import type { OfficeScene } from "@/lib/office/types";

type SceneFile = {
  office: { width: number; height: number };
  seats: {
    label: string;
    x: number;
    y: number;
    width: number;
    zIndex: number;
    character: { id: string; width: number; height: number; animations: { typing: string[] } };
  }[];
};

const FILE = path.join(process.cwd(), "office", "office_1.json");

let cache: { modified: number; scene: Promise<OfficeScene> } | undefined;

/**
 * The office layout from office/office_1.json. The file embeds every image and is
 * about 12 MB, so only positions are sent on; the same images are served from /public.
 */
export async function getOfficeScene(): Promise<OfficeScene> {
  const modified = (await stat(FILE)).mtimeMs;
  if (cache?.modified !== modified) cache = { modified, scene: load() };
  return cache.scene;
}

async function load(): Promise<OfficeScene> {
  const { office, seats } = JSON.parse(await readFile(FILE, "utf8")) as SceneFile;
  return {
    width: office.width,
    height: office.height,
    background: "/modern-office.png",
    // Seats are filled in the file's order: Analyst, Developer, Reviewer, Tester.
    seats: seats.slice(0, AGENT_KEYS.length).map((seat, index) => {
      const { id, width, height, animations } = seat.character;
      const folder = `/office/${id.replaceAll("_", "-")}`;
      return {
        agent: AGENT_KEYS[index],
        label: seat.label,
        x: seat.x,
        y: seat.y,
        width: seat.width,
        height: (seat.width * height) / width,
        zIndex: seat.zIndex,
        frames: animations.typing.map((_, frame) => `${folder}/typing-${frame}.png`),
      };
    }),
  };
}
