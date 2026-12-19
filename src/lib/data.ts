// All numbers on the site come from these two files, made by scripts/pack_site.py
// from the retrained XGBoost models (see scripts/README.md).
import scoresJson from "@/data/scores.json";
import shapJson from "@/data/shap.json";

export type Model = "full" | "nt";
export type Family = "DoS" | "Probe" | "R2L" | "U2R";
export type Scope = "all" | "seen" | "unseen";

export interface AttackType {
  attack: string;
  family: Family;
  seen: boolean; // true if this attack name appears in KDDTrain+
  n: number;
  full: number[]; // 100 score bins: bin k holds flows with score in [k/100, (k+1)/100)
  nt: number[];
}

export interface ShapFlow {
  id: number;
  attack: string;
  family: string;
  seen: string;
  score: Record<Model, number>;
  shap: Record<Model, { f: string; v: number; s: number }[]>;
}

export const NORMAL = scoresJson.normal as { n: number; full: number[]; nt: number[] };
export const ATTACKS = scoresJson.attacks as AttackType[];
export const SHAP_FLOWS = shapJson as ShapFlow[];

export const FAMILIES: Family[] = ["DoS", "Probe", "R2L", "U2R"];

export const FAMILY_INFO: Record<Family, { name: string; what: string; example: string }> = {
  DoS: {
    name: "Denial of Service",
    what: "Floods a system with traffic until it stops responding.",
    example: "neptune sends thousands of half-open connections.",
  },
  Probe: {
    name: "Probe",
    what: "Scans a network to find weak spots before an attack.",
    example: "mscan sweeps many hosts and ports looking for open services.",
  },
  R2L: {
    name: "Remote to Local",
    what: "An outsider tries to get in, for example by guessing passwords.",
    example: "guess_passwd tries login after login over telnet or FTP.",
  },
  U2R: {
    name: "User to Root",
    what: "A normal user tries to become the administrator.",
    example: "buffer_overflow crashes a program to get a root shell.",
  },
};

export const MODEL_NAME: Record<Model, string> = {
  full: "All features",
  nt: "No traffic features",
};

/** Cut-off as a whole number of hundredths, so 0.5 → 50. A flow is flagged when score ≥ k/100. */
export const toK = (cutoff: number) => Math.round(cutoff * 100);

const sumFrom = (bins: number[], k: number) => {
  let s = 0;
  for (let i = k; i < bins.length; i++) s += bins[i];
  return s;
};

export const inScope = (a: AttackType, scope: Scope) =>
  scope === "all" || (scope === "seen" ? a.seen : !a.seen);

export interface Result {
  attacks: number;
  caught: number;
  missed: number;
  recall: number; // %
  missedPct: number; // %
  normals: number;
  falseAlarms: number;
  far: number; // false-alarm rate, %
}

export function evaluate(model: Model, cutoff: number, list: AttackType[] = ATTACKS): Result {
  const k = toK(cutoff);
  let attacks = 0;
  let caught = 0;
  for (const a of list) {
    attacks += a.n;
    caught += sumFrom(a[model], k);
  }
  const falseAlarms = sumFrom(NORMAL[model], k);
  const missed = attacks - caught;
  return {
    attacks,
    caught,
    missed,
    recall: attacks ? (100 * caught) / attacks : 0,
    missedPct: attacks ? (100 * missed) / attacks : 0,
    normals: NORMAL.n,
    falseAlarms,
    far: (100 * falseAlarms) / NORMAL.n,
  };
}

export const attacksIn = (family?: Family, scope: Scope = "all") =>
  ATTACKS.filter((a) => (!family || a.family === family) && inScope(a, scope));

export function caughtOf(a: AttackType, model: Model, cutoff: number) {
  return sumFrom(a[model], toK(cutoff));
}

/** Missed attacks and false-alarm rate at every cut-off 0.01 … 0.99. */
export function curve(model: Model, list: AttackType[] = ATTACKS) {
  const pts: { cutoff: number; missed: number; far: number }[] = [];
  for (let k = 1; k <= 99; k++) {
    const r = evaluate(model, k / 100, list);
    pts.push({ cutoff: k / 100, missed: r.missed, far: r.far });
  }
  return pts;
}

/** Score histogram in 50 bins (0.02 wide) for attacks in the list and for normal traffic. */
export function histogram(model: Model, list: AttackType[] = ATTACKS) {
  const bins = Array.from({ length: 50 }, (_, i) => ({ lo: i / 50, attacks: 0, normals: 0 }));
  for (const a of list) a[model].forEach((c, i) => (bins[Math.floor(i / 2)].attacks += c));
  NORMAL[model].forEach((c, i) => (bins[Math.floor(i / 2)].normals += c));
  return bins;
}

export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export const pct = (n: number, d = 1) => `${n.toFixed(d).replace(/\.0+$/, "")}%`;

// Figures from the final report that this site does not recompute.
export const REPORT = {
  trainFlows: 125973,
  testFlows: 22544,
  features: 121,
  reliability: [
    { scope: "All attacks", fk: 0.965, fu: 0.886, sk: 0.737, su: 0.692, small: false },
    { scope: "DoS", fk: 0.97, fu: 0.859, sk: 0.748, su: 0.685, small: false },
    { scope: "Probe", fk: 0.975, fu: 0.928, sk: 0.737, su: 0.711, small: false },
    { scope: "R2L", fk: 0.916, fu: 0.749, sk: 0.756, su: 0.533, small: true },
    { scope: "U2R", fk: 0.694, fu: 0.676, sk: 0.6, su: 0.7, small: true },
    { scope: "DoS after Isolation Forest fix", fk: 0.969, fu: 0.677, sk: 0.758, su: 0.679, small: false },
  ],
  fixes: [
    { family: "DoS", fix: "XGBoost + Isolation Forest trained on normal traffic only", before: "53.3% of unseen DoS missed", after: "38.3% missed", cost: "False alarms 2.84% → 3.11%" },
    { family: "Probe", fix: "Same XGBoost + Isolation Forest", before: "mscan: 296 of 996 caught", after: "955 of 996 caught", cost: "+26 false alarms" },
    { family: "R2L", fix: "Weighted CatBoost hybrid + UDP rule for unseen SNMP traffic", before: "Recall 6.65%", after: "Recall 95.09%", cost: "False-positive rate 15.78%" },
    { family: "U2R", fix: "No traffic features, U2R rows ×10, cut-off 0.05", before: "11 of 67 caught", after: "48 of 67 caught", cost: "False alarms 2.8% → 4.4%" },
  ],
  fairRecall: 93.9,
  fairFar: 4.4,
};
