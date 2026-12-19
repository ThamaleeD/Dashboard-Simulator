"use client";
// SHAP for the model picked on the dashboard: one connection clue by clue, then the top clues over many connections.
// Pushes are measured from the model's decision line, and they add up exactly to its answer (scripts/three_why.py).
import { useMemo, useState } from "react";
import global from "@/data/global.json";
import trees from "@/data/trees.json";
import raw from "@/data/why.json";
import type { Family } from "@/lib/data";
import { MACHINES } from "@/lib/machines";
import { T, TYPE, clue, clueName } from "@/lib/three";

export type Key = "xgb" | "rf" | "iso" | "fix";
type Row = [end: number, top: [string, string | number, number][], push: number[], rank: number[]]; // rank -1 = a word, not a number
const W = raw as unknown as Record<Key, { base: number; rows: Row[] }>;
const TOP = global.top as unknown as Record<Key, [string, number][]>;
const SHORT: Record<string, string> = { dst_host_srv_count: "Recent use of this service", count: "Connections in 2 seconds", same_srv_rate: "Connections to same service", dst_host_rerror_rate: "Refused connections", srv_count: "Same-service connections in 2 seconds" };
export const shortName = (f: string) => SHORT[f] ?? clueName(f);
const PICKS: [string, number][] = [["Known attack", trees.runs[0].flow], ["New attack", trees.runs[1].flow], ["Password guessing", MACHINES.examples[3].flow], ["Normal traffic", trees.runs[2].flow]];

const VW = 600, LANE = 84, PAD = 16;
const LOW = [86, 74, 214], HIGH = [232, 227, 255];
const shade = (r: number) => (r < 0 ? "#8d96a8" : `rgb(${LOW.map((v, i) => Math.round(v + (HIGH[i] - v) * r)).join(",")})`);

export default function Why({ model, name, family }: { model: Key; name: string; family: Family | null }) {
  const [pick, setPick] = useState(PICKS[0][1]);
  const { base, rows } = W[model];
  const [end, top] = rows[pick];
  const attack = T.flows[pick].attack, bad = attack !== "normal";
  const flagged = model === "fix" ? end > 0 : !!T.flows[pick].flag[["xgb", "rf", "iso"].indexOf(model)];
  const verdict = bad ? (flagged ? ["Caught", "c"] : ["Got past", "m"]) : flagged ? ["False alarm", "f"] : ["Correctly let through", "n"];
  const who = bad ? `${attack}, ${TYPE[attack]?.seen === false ? "a new" : "a known"} attack` : "normal traffic";

  // Walk from the model's starting point to its answer.
  const rest = end - base - top.reduce((s, t) => s + t[2], 0);
  let at = base;
  const steps = [...top.map(([f, v, p]) => ({ label: shortName(f), value: clue(f, v)[1], p })), { label: "All other clues", value: "", p: rest }].map((s) => ({ ...s, from: at, to: (at += s.p) }));
  const all = [0, base, ...steps.map((s) => s.to)], span = Math.max(...all) - Math.min(...all);
  // Always leave room on both sides of the decision line.
  const lo = Math.min(...all, -0.25 * span), hi = Math.max(...all, 0.25 * span), pad = (hi - lo) * 0.07;
  const X = (v: number) => (100 * (v - lo + pad)) / (hi - lo + 2 * pad);

  const swarm = useMemo(() => {
    const ids = T.views[family ?? "all"], flat = ids.flatMap((i) => rows[i][2]).sort((a, b) => a - b);
    const a = Math.min(-1e-6, flat[Math.floor(flat.length * 0.01)]), b = Math.max(1e-6, flat[Math.ceil(flat.length * 0.99) - 1]);
    const x = (v: number) => PAD + ((VW - 2 * PAD) * (Math.min(b, Math.max(a, v)) - a)) / (b - a);
    const dots = TOP[model].map((_, k) => {
      const pile: Record<number, number> = {};
      return ids.map((i) => {
        const px = x(rows[i][2][k]), bin = Math.round(px / 7), n = (pile[bin] = (pile[bin] ?? -1) + 1);
        return { i, x: px, dy: Math.max(-34, Math.min(34, (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 4.2)), c: shade(rows[i][3][k]) };
      });
    });
    return { x, dots };
  }, [model, family, rows]);

  return (
    <section className="why" id="why" aria-label="SHAP explanation">
      <header>
        <h2>Why did {name === "Our improved model" ? "our improved model" : name} decide that?</h2>
        <p>SHAP measures how hard each clue pushed the answer.</p>
      </header>
      <div className="why-in">
        <div className="why-card">
          <div className="why-picks" role="group" aria-label="Connection">
            {PICKS.map(([t, i]) => <button key={t} type="button" aria-pressed={pick === i} onClick={() => setPick(i)}>{t}</button>)}
          </div>
          <h3>One connection: {who}</h3>
          <div className="why-walk" key={`${model}-${pick}`}>
            <div className="why-line"><span /><div><u style={{ left: `${X(0)}%` }} /></div></div>
            <div className="why-row ends"><span /><div><em style={{ right: `${100 - X(0)}%` }}>← Normal</em><em style={{ left: `${X(0)}%` }}>Attack →</em></div></div>
            {steps.map((s, i) => (
              <div key={i} className="why-row">
                <span>{s.label}{s.value && <b>{s.value}</b>}</span>
                <div>
                  <i className={s.p > 0 ? "a" : "n"} style={{ left: `${X(Math.min(s.from, s.to))}%`, width: `${X(Math.max(s.from, s.to)) - X(Math.min(s.from, s.to))}%`, transformOrigin: s.p > 0 ? "left" : "right", animationDelay: `${0.25 + i * 0.4}s` }} />
                </div>
              </div>
            ))}
            <div className="why-row last">
              <span>{name}&apos;s answer</span>
              <div><i className={`ball ${verdict[1]}`} style={{ left: `${X(end)}%`, animationDelay: "2.7s" }} /></div>
            </div>
          </div>
          <p className={`why-end ${verdict[1]}`} aria-live="polite"><i />{verdict[0]}</p>
        </div>

        <div className="why-card">
          <h3>Its top five clues, over {T.views[family ?? "all"].length} {family ? `${family} attacks` : "connections"}</h3>
          <p>Each dot is a real connection. Click one to explain it.</p>
          <div className="why-swarm">
            <div className="why-names">{TOP[model].map(([f]) => <span key={f}>{shortName(f)}</span>)}</div>
            <div>
              <svg viewBox={`0 0 ${VW} ${LANE * 5}`} role="img" aria-label="How far each clue pushed each connection toward normal (left) or attack (right)">
                <line x1={swarm.x(0)} x2={swarm.x(0)} y1={0} y2={LANE * 5} className="zero" />
                {swarm.dots.map((lane, k) => (
                  <g key={k} transform={`translate(0 ${LANE * (k + 0.5)})`}>
                    {lane.map((d, n) => (
                      <circle key={n} r={3.6} cx={0} cy={0} fill={d.c} style={{ transform: `translate(${d.x}px, ${d.dy}px)` }} onClick={() => setPick(d.i)}>
                        <title>{`${T.flows[d.i].attack}: ${d.x > swarm.x(0) ? "toward attack" : "toward normal"}`}</title>
                      </circle>
                    ))}
                    <circle className="me" r={8} cx={0} cy={0} style={{ transform: `translate(${swarm.x(rows[pick][2][k])}px, ${swarm.dots[k].find((d) => d.i === pick)?.dy ?? 0}px)` }} />
                  </g>
                ))}
              </svg>
              <p className="why-axis"><span>← Pushed toward normal</span><span>Pushed toward attack →</span></p>
            </div>
          </div>
          <p className="why-key"><span><i style={{ background: shade(0) }} />low number</span><span><i style={{ background: shade(1) }} />high number</span><span><i style={{ background: shade(-1) }} />a word, like the service</span><span><i className="ring" />the one being explained</span></p>
        </div>
      </div>
    </section>
  );
}
