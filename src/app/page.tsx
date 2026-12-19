"use client";
import Link from "next/link";
import { useState } from "react";
import Forest, { Shape } from "@/components/Forest";
import raw from "@/data/global.json";
import team from "@/data/team.json";
import { fmt, type Family } from "@/lib/data";
import { MACHINES } from "@/lib/machines";
import Why, { shortName, type Key } from "@/components/Why";
import { T } from "@/lib/three";

const G = raw as unknown as { top: Record<Key, [string, number][]>; fix: { missed: Record<string, number>; fa: number } };
const MODELS: { key: Key; name: string; shape: Shape; how: string; fa: number }[] = [
  { key: "xgb", name: "XGBoost", shape: "row", how: "Reads its 200 trees one after another. Each tree corrects the last.", fa: T.models.xgb.test.fa },
  { key: "rf", name: "Random Forest", shape: "pack", how: "All 200 trees vote at the same time. The majority wins.", fa: T.models.rf.test.fa },
  { key: "iso", name: "Isolation Forest", shape: "wild", how: "Never studies attacks. It flags whatever looks strange.", fa: T.models.iso.test.fa },
  { key: "fix", name: "Our improved model", shape: "row", how: "XGBoost, ignoring misleading clues and flagging sooner.", fa: G.fix.fa },
];
const FAMILIES: [Family, string][] = [["DoS", "DoS: flooding"], ["Probe", "Probe: scanning"], ["R2L", "R2L: breaking in"], ["U2R", "U2R: taking over"]];
type Type = (typeof T.types)[number];
const missOf = (t: Type, m: Key) => (m === "fix" ? G.fix.missed[t.attack] : t.missed[["xgb", "rf", "iso"].indexOf(m)]);
const tally = (types: Type[], m: Key, whole?: Family | "all") => {
  const n = types.reduce((s, t) => s + t.n, 0);
  // Random Forest totals are the ones published in the team repo (scripts/team_results.py).
  const missed = m === "rf" && whole ? (whole === "all" ? T.models.rf.test.missed : team.rf[whole]) : types.reduce((s, t) => s + missOf(t, m), 0);
  return { n, caught: n - missed, pct: Math.round((100 * (n - missed)) / n), miss: missed / n };
};

export default function Dashboard() {
  const [key, setKey] = useState<Key>("xgb");
  const [family, setFamily] = useState<Family | null>(null);
  const model = MODELS.find((m) => m.key === key)!;
  const types = T.types.filter((t) => !family || t.family === family).sort((a, b) => b.n - a.n);
  const now = tally(types, key, family ?? "all"), fresh = tally(T.types.filter((t) => !t.seen), key);
  const label = FAMILIES.find(([f]) => f === family)?.[1];
  const rows = family
    ? [...types.slice(0, 4).map((t) => ({ id: t.attack, name: t.attack, isNew: !t.seen, ...tally([t], key) })), ...(types.length > 4 ? [{ id: "rest", name: `${types.length - 4} smaller ones`, isNew: false, ...tally(types.slice(4), key) }] : [])]
    : FAMILIES.map(([f, name]) => ({ id: f as string, name, isNew: false, ...tally(T.types.filter((t) => t.family === f), key, f) }));
  const top = G.top[key];

  return (
    <div className="db">
      <div className="db-in">
        <div className="db-models" role="group" aria-label="Model">
          {MODELS.map((m) => (
            <button key={m.key} type="button" aria-pressed={key === m.key} onClick={() => setKey(m.key)}>
              <span>{m.name}</span><b>{tally(T.types, m.key, "all").pct}%</b><small>of attacks caught</small>
            </button>
          ))}
        </div>

        <section className="db-live" aria-label="Live model">
          <header>
            <h1>{model.name}</h1>
            <p>{model.how}</p>
          </header>
          <Forest shape={model.shape} missed={now.miss}>
            <p className="db-tag" data-ball="caught"><b>{now.pct}%</b><span><i className="c" />{family && `of ${family} `}caught</span></p>
            <p className="db-tag" data-ball="missed"><b>{100 - now.pct}%</b><span><i className="m" />{family && `of ${family} `}got past</span></p>
          </Forest>
        </section>

        <div className="db-row">
          <section>
            <header>
              <h2>{label ?? "Attacks caught, by type"}</h2>
              {family ? <button type="button" onClick={() => setFamily(null)}>Show all types</button> : <small>Click one to see inside</small>}
            </header>
            <ul>
              {rows.map((r) => {
                const inner = <><span>{r.name}{r.isNew && <em>new</em>}</span><i><u style={{ width: `${r.pct}%` }} /></i><b>{r.pct}%</b></>;
                const tip = `${fmt(r.caught)} of ${fmt(r.n)} caught`;
                return <li key={r.id}>{family ? <div title={tip}>{inner}</div> : <button type="button" title={tip} onClick={() => setFamily(r.id as Family)}>{inner}</button>}</li>;
              })}
            </ul>
          </section>
          <section>
            <header><h2>What it looks at most</h2><small>Share of its decisions (SHAP)</small></header>
            <ul className="v">
              {top.map(([f, p]) => <li key={f}><div><span>{shortName(f)}</span><i><u style={{ width: `${(100 * p) / 40}%` }} /></i><b>{p}%</b></div></li>)}
            </ul>
          </section>
          <section className="db-nums">
            <p><b>{fresh.pct}%</b>of brand-new attacks caught</p>
            <p><b>{fmt(model.fa)}</b>false alarms in {fmt(T.totals.test.normal)} normal connections</p>
          </section>
        </div>
        <p className="db-note">
          {key === "fix" ? "We tuned this model on the test data, so it still needs checking on new data. " : ""}
          Real results on {fmt(T.totals.test.attacks)} test attacks. The moving dots show the same shares, and the trees are a drawing.
          <a href="#why">See why it decided that</a>
          <Link href="/steps">See it step by step</Link>
        </p>
      </div>
      <Why model={key} name={model.name} family={family} />
    </div>
  );
}
