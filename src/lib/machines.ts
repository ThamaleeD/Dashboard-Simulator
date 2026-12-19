// How each algorithm judges the same connection, and the report's fix (made by scripts/three_machines.py).
import raw from "@/data/machines.json";
import type { Family } from "./data";

interface Example {
  flow: number;
  x: number[]; // XGBoost's answer after each of 200 trees (0-100, flagged from 50)
  v: string; // Random Forest: one "1" (attack) or "0" (normal) per tree
  p: number;
  left: number[]; // Isolation Forest: connections still alike after each question of its most typical tree
  need: number; // average number of questions over all 200 trees
}
interface Data {
  cut: number;
  examples: Example[];
  seen: number[]; // % of attacks caught per model, for attack types that were in the training data
  unseen: number[]; // the same for new attack types
  nSeen: number;
  nUnseen: number;
  onlyIso: number;
  onlyTrees: number;
  xgbOrIso: { missed: number; fa: number };
  fix: { missed: number; fa: number; family: Record<Family, number> }[];
  fixFlags: string[];
}
export const MACHINES = raw as unknown as Data;

/** Why the models agreed or disagreed, in the same order as MACHINES.examples. */
export const EXAMPLES: [string, string][] = [
  ["All three catch this one: neptune.", "The training data is full of neptune attacks, so the tree models recognise it. It also looks nothing like normal traffic, so Isolation Forest finds it strange."],
  ["Only Isolation Forest catches this one: apache2.", "apache2 was not in the training data, so the tree models had nothing to match it with. Isolation Forest needs no examples. It just noticed something strange."],
  ["Only the tree models catch this one: back.", "back was in the training data, so the tree models remember it. To Isolation Forest it looks like ordinary traffic, so it lets it through."],
  ["All three miss this one: guess_passwd.", "Someone guessing a password looks like someone logging in. The tree models see normal clues, and Isolation Forest sees nothing strange."],
];
