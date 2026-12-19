"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import TreeSim from "@/components/TreeSim";
import raw from "@/data/trees.json";
import { fmt } from "@/lib/data";
import { MACHINES } from "@/lib/machines";
import { T, clue } from "@/lib/three";

type Row = [attack: string, service: string, sent: number, back: number, flag: string, count: number];
type Split = "train" | "test";
const D = raw as unknown as { rows: Record<Split, Row[]>; families: Record<Split, Record<string, number>> };
const CHAPTERS = ["Training data", "Test data", "Tree by tree", "What got missed", "How we fixed it"];
const KINDS: [string, string][] = [["Normal", "Normal traffic"], ["DoS", "DoS: flooding"], ["Probe", "Probe: scanning"], ["R2L", "R2L: breaking in"], ["U2R", "U2R: taking over"]];
const SEEN = Object.fromEntries(T.types.map((t) => [t.attack, t.seen]));
const newIn = (f: string) => T.types.filter((t) => t.family === f && !t.seen).reduce((s, t) => s + t.n, 0);

function DataView({ split }: { split: Split }) {
  const fam = D.families[split], max = Math.max(...Object.values(fam)), test = split === "test";
  return (
    <div className="da">
      <div>
        <h2>Five real rows</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Answer</th><th>Service</th><th>Data sent</th><th>Data sent back</th><th>How it ended</th></tr></thead>
            <tbody>
              {D.rows[split].map(([a, service, sent, back, flag]) => (
                <tr key={a}>
                  <td className={a === "normal" ? "nrm" : "atk"}>{a === "normal" ? "Normal" : `Attack: ${a}`}{test && SEEN[a] === false && " (new)"}</td>
                  <td>{clue("service", service)[1]}</td><td>{clue("src_bytes", sent)[1]}</td><td>{clue("dst_bytes", back)[1]}</td><td>{clue("flag", flag)[1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="da-clean">
          {test
            ? "We prepared this file the same way. The models never see the answer column. We use it only to check them."
            : "Cleaning: we found no missing values and no duplicate rows, removed 2 columns that don't help (difficulty and num_outbound_cmds), and turned words such as “http” into numbers the trees can read."}
        </p>
      </div>
      <div>
        <h2>What is inside</h2>
        <div className="ba" key={split}>
          {KINDS.map(([k, label]) => (
            <div key={k}>
              <p><span>{label}</span><b>{fmt(fam[k])}</b></p>
              <i className={k === "Normal" ? "n" : ""} style={{ width: `${(100 * fam[k]) / max}%` }} />
              {test && k !== "Normal" && <small>{fmt(newIn(k))} are new kinds of attack</small>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const MISSED: [string, string, string][] = [
  ["R2L", "R2L: breaking in", "They look like ordinary logins, and training had only 995 examples."],
  ["DoS", "DoS: flooding", "917 of the 923 were new kinds of attack."],
  ["Probe", "Probe: scanning", "All were new kinds. Most scanned slowly, so they looked calm."],
  ["U2R", "U2R: taking over", "Training had only 52 examples."],
];
const [F0, F1, F2] = MACHINES.fix;
const TRIED = [
  { name: "XGBoost on its own", ...F0, note: "Where we started." },
  { name: "Remove the “how busy is the network” clues", ...F1, note: "Those clues change between the two files, so they misled the trees." },
  { name: "Mix two models: XGBoost + Isolation Forest", ...MACHINES.xgbOrIso, note: "If either one says attack, we flag it. This catches more new attacks." },
  { name: "Remove those clues and flag when 5% sure, not 50%", ...F2, note: "Our best result. Missed attacks drop by 68%." },
];

export default function Home() {
  const [ch, setCh] = useState(0);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") document.querySelector<HTMLElement>(".tt-go")?.click();
      else if (e.key === "ArrowLeft" || e.key === "PageUp") setCh((c) => Math.max(0, c - 1));
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const total = (s: Split) => fmt(T.totals[s].attacks + T.totals[s].normal);
  const next = (label: string, to: number) => (
    <div className="tt-foot">
      <button type="button" className="tt-go" onClick={() => setCh(to)}>{label}</button>
      <p><Link href="/">Back to the dashboard</Link></p>
    </div>
  );

  return (
    <div className="tt">
      <div className="wrap tt-in">
        <nav className="tt-nav" aria-label="Steps">
          {CHAPTERS.map((c, i) => <button key={c} type="button" aria-current={ch === i ? "step" : undefined} onClick={() => setCh(i)}>{i + 1}. {c}</button>)}
        </nav>
        {ch === 0 && (
          <>
            <h1>The models learn from {total("train")} past connections.</h1>
            <p className="lead">Each row is one connection, and we already know the answer: attack or normal.</p>
            <DataView split="train" />
            {next("See the test data", 1)}
          </>
        )}
        {ch === 1 && (
          <>
            <h1>We test them on {total("test")} connections they never saw.</h1>
            <p className="lead">It has the same four families, but {fmt(MACHINES.nUnseen)} of the {fmt(T.totals.test.attacks)} attacks are new kinds that were not in the training data.</p>
            <DataView split="test" />
            {next("Run the trees", 2)}
          </>
        )}
        {ch === 2 && <TreeSim onDone={() => setCh(3)} />}
        {ch === 3 && (
          <>
            <h1>XGBoost missed {fmt(F0.missed)} attacks. Most were break-ins.</h1>
            <div className="ba big">
              {MISSED.map(([f, label, why]) => {
                const n = F0.family[f as "R2L"];
                return <div key={f}><p><span>{label}</span><b>{fmt(n)} missed of {fmt(D.families.test[f])}</b></p><i style={{ width: `${(100 * n) / F0.family.R2L}%` }} /><small>{why}</small></div>;
              })}
            </div>
            {next("How did we fix it?", 4)}
          </>
        )}
        {ch === 4 && (
          <>
            <h1>Mixing models helped. Changing what XGBoost looks at helped most.</h1>
            <div className="ba big">
              {TRIED.map((t, i) => (
                <div key={t.name} className={i === 3 ? "best" : ""}>
                  <p><span>{t.name}</span><b>{fmt(t.missed)} missed</b></p>
                  <i style={{ width: `${(100 * t.missed) / F0.missed}%`, animationDelay: `${i * 0.5}s` }} />
                  <small>{t.note} False alarms: {fmt(t.fa)}.</small>
                </div>
              ))}
            </div>
            <p className="lead">{fmt(F2.family.R2L)} of the {fmt(F2.missed)} still missed are R2L break-ins. We chose these settings using the test data, so they need checking on new data.</p>
            {next("Start again", 0)}
          </>
        )}
      </div>
    </div>
  );
}
