"use client";
// One attack walks down the real trees of each model, tree by tree.
import { useEffect, useState } from "react";
import raw from "@/data/trees.json";
import { MACHINES } from "@/lib/machines";
import { fmt } from "@/lib/data";
import { T, clue } from "@/lib/three";

type Question = [feature: string, value: string | number, yes: number];
interface Tree { d: number[]; q: Question[]; r: number } // turns (0 left, 1 right), first 3 questions, result
type Key = "xgb" | "rf" | "iso";
const DATA = raw as unknown as { usual: number; runs: ({ attack: string; flow: number; alone: number; votes: number; x: number[] } & Record<Key, Tree[]>)[] };
const TREES = 10, ALL = 200, STEPS = 4; // each tree: 3 questions, then its answer

const MODELS: { key: Key; name: string; read: string; side: string; rule: string; short: string }[] = [
  { key: "xgb", name: "XGBoost", read: "XGBoost reads its trees one by one.", side: "Score so far", rule: "Each tree corrects the answer of the trees before it.", short: "Each tree corrects the one before." },
  { key: "rf", name: "Random Forest", read: "In Random Forest, every tree votes on its own.", side: "Votes so far", rule: "The trees don't see each other's answers. The majority wins.", short: "Every tree votes. The majority wins." },
  { key: "iso", name: "Isolation Forest", read: "Isolation Forest asks: does it end up alone?", side: "Ended up alone", rule: "The questions are random. Strange connections end up alone, and normal ones stay in a crowd.", short: "Strange connections end up alone." },
];
const CASES = ["A known attack", "A brand-new attack", "Normal traffic"];
const RUNS = MODELS.length * CASES.length;

const endTitle = (m: Key, a: number) =>
  ({
    xgb: ["Flagged. It looks like attacks from the training data.", "Missed. This attack looked normal to its trees.", "Correct. It looks like normal traffic, so it goes through."],
    rf: ["Flagged. All 200 trees voted attack.", `Missed. Only ${DATA.runs[1].votes} of 200 trees voted attack.`, "Correct. No tree voted attack, so it goes through."],
    iso: ["Flagged. It ended up alone, so it is strange.", "Flagged. It is new, but it is strange too.", "Correct. It stayed in the crowd, so it goes through."],
  })[m][a];

const YES_NO = ["logged_in", "root_shell", "is_guest_login", "land", "is_host_login", "su_attempted"];
function words([f, v, yes]: Question): [string, string] {
  if (typeof v === "string") return [clue(f, v).join(": ") + "?", yes ? "Yes" : "No"];
  if (YES_NO.includes(f)) return [clue(f, 1)[0] + "?", yes ? "No" : "Yes"];
  const cut = f.endsWith("_rate") ? Math.ceil(v * 100) / 100 : Math.ceil(v);
  const [label, val] = clue(f, cut);
  return [`${label}: under ${val}?`, yes ? "Yes" : "No"];
}

const X = (level: number, i: number) => ((i + 0.5) / 2 ** level) * 100;
const Y = [17, 41, 65, 85];

function BigTree({ tree, n, step, model }: { tree: Tree; n: number; step: number; model: Key }) {
  const spots = [0];
  tree.d.forEach((d, i) => spots.push(spots[i] * 2 + d));
  const depth = tree.d.length;
  const at = Math.min(step, depth);
  const done = step >= STEPS - 1 + (depth ? 0 : 1) || step > depth;
  const isUp = model === "iso" ? tree.r <= 1 : tree.r === 1;
  const asked = tree.q.slice(0, Math.min(step, depth));
  const result = model === "iso" ? (tree.r <= 1 ? "Alone" : `${tree.r} others like it`) : tree.r ? "Attack" : "Normal";
  return (
    <div className="tt-tree" role="img" aria-label={`Tree ${n}${done ? `: ${result}` : ""}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[0, 1, 2].flatMap((l) =>
          Array.from({ length: 2 ** (l + 1) }, (_, i) => (
            <line key={`${l}-${i}`} x1={X(l, i >> 1)} y1={Y[l]} x2={X(l + 1, i)} y2={Y[l + 1]} className={l < at && spots[l + 1] === i ? "on" : ""} />
          )),
        )}
      </svg>
      <b>Tree {n}</b>
      {[0, 1, 2, 3].flatMap((l) => Array.from({ length: 2 ** l }, (_, i) => <i key={`${l}-${i}`} className="tt-node" style={{ left: `${X(l, i)}%`, top: `${Y[l]}%` }} />))}
      <i key={n} className={`tt-dot ${done ? (isUp ? "up" : "down") : ""}`} style={{ left: `${X(at, spots[at])}%`, top: `${Y[at]}%` }} />
      {asked.map((q, i) => {
        const [text, answer] = words(q);
        return <div key={i} className="tt-q" style={{ left: `clamp(94px, ${X(i, spots[i])}%, calc(100% - 94px))`, top: `${Y[i]}%` }}>{text} <strong>{answer}</strong></div>;
      })}
      {asked.length > 0 && <p className="tt-cap">{words(asked[asked.length - 1]).join(" ")}</p>}
      {done && <div className={`tt-leaf edge${at === 3 ? spots[at] : ""} ${isUp ? "atk" : "nrm"}`} style={{ left: `${X(at, spots[at])}%`, top: `${Y[at]}%` }}>{result}</div>}
    </div>
  );
}

/** The three strongest clues behind a verdict, from SHAP. */
function Factors({ flow, model }: { flow: number; model: number }) {
  return (
    <div className="tt-why">
      <h2>What decided it (SHAP)</h2>
      <ul>
        {T.flows[flow].shap[model].slice(0, 3).map(([f, v, push]) => {
          const [label, val] = clue(f, v);
          return <li key={f}><span>{label}: <b>{val}</b></span><em className={push > 0 ? "atk" : "nrm"}>{push > 0 ? "attack" : "normal"}</em></li>;
        })}
      </ul>
    </div>
  );
}

export default function TreeSim({ onDone }: { onDone: () => void }) {
  const [run, setRun] = useState(0); // model × case, then the summary
  const [tick, setTick] = useState(-1); // -1 = waiting; 4 ticks per tree; then the other 190 trees
  const [look, setLook] = useState<number | null>(null); // tree picked by hand
  const mi = Math.min(2, Math.floor(run / 3)), m = MODELS[mi], a = run % 3;
  const last = TREES * STEPS;
  const over = tick >= last;

  useEffect(() => {
    if (tick < 0 || over || run >= RUNS) return;
    const tree = Math.floor(tick / STEPS);
    const t = setTimeout(() => setTick(tick + 1), tree === 0 ? (run ? 700 : 1300) : tree === 1 ? (run ? 450 : 800) : 260);
    return () => clearTimeout(t);
  }, [tick, over, run]);

  const open = (r: number, start = false) => {
    setRun(r);
    setTick(start ? 0 : -1);
    setLook(null);
  };
  if (run >= RUNS)
    return (
      <>
        <h1>Each model catches different attacks.</h1>
        <ol className="tt-sum">
          {MODELS.map((x, i) => {
            const { train, test } = T.models[x.key], { train: A, test: B } = T.totals;
            return (
              <li key={x.key}>
                <div><h2>{x.name}</h2><p>{x.short} Catches {MACHINES.unseen[i]} of every 100 new attacks.</p></div>
                <p><b>{fmt(train[train.length - 1].missed)} missed</b>of {fmt(A.attacks)} in the training data</p>
                <p><b className="atk">{fmt(test.missed)} missed</b>of {fmt(B.attacks)} in the test data</p>
              </li>
            );
          })}
        </ol>
        <div className="tt-foot">
          <button type="button" className="tt-go" onClick={onDone}>Who got missed?</button>
          <p><button type="button" className="tt-back" onClick={() => open(0)}>Run the trees again</button></p>
        </div>
      </>
    );

  const trees = DATA.runs[a][m.key];
  const now = Math.min(TREES - 1, Math.floor(Math.max(0, tick) / STEPS));
  const finished = over ? TREES : Math.max(0, Math.floor((tick + 1) / STEPS)); // trees that have answered
  const up = (t: Tree) => (m.key === "iso" ? t.r <= 1 : t.r === 1);
  const count = over ? (m.key === "rf" ? DATA.runs[a].votes : DATA.runs[a].alone) : trees.slice(0, finished).filter(up).length;
  const of = over ? ALL : finished;
  const { x: score, flow } = DATA.runs[a];
  const bar = m.key === "xgb" ? (over ? score[TREES] : finished ? score[finished - 1] : 50) : of ? (100 * count) / of : 0;
  const mark = m.key === "iso" ? (100 * DATA.usual) / ALL : 50;
  const said = m.key === "xgb" ? (of ? `After ${of} ${of === 1 ? "tree" : "trees"}: leaning ${bar >= 50 ? "attack" : "normal"}` : "No trees read yet") : m.key === "rf" ? `${count} of ${of} say attack` : `Alone in ${count} of ${of} trees`;
  const flagged = !!T.flows[flow].flag[mi];

  return (
    <>
        <div className="tt-top">
          <div role="group" aria-label="Model">
            {MODELS.map((x, i) => <button key={x.key} type="button" aria-pressed={mi === i} onClick={() => open(i * 3 + a)}>{x.name}</button>)}
          </div>
          <div role="group" aria-label="Connection">
            {CASES.map((t, i) => <button key={t} type="button" aria-pressed={a === i} onClick={() => open(mi * 3 + i)}>{t}</button>)}
          </div>
        </div>
        <h1 aria-live="polite">{over ? endTitle(m.key, a) : m.read}</h1>
        <div className="tt-main">
          <BigTree tree={trees[look ?? now]} n={(look ?? now) + 1} step={look !== null || over ? STEPS : Math.max(0, tick % STEPS)} model={m.key} />
          <div className="tt-side">
            {!over && <p>{m.rule}</p>}
            <div className="tt-chips" role="group" aria-label="Trees">
              {trees.map((t, i) => (
                <button key={i} type="button" disabled={!over} aria-label={`Tree ${i + 1}`} aria-current={tick >= 0 && (look ?? now) === i ? "true" : undefined} className={i < finished ? (up(t) ? "up" : "down") : ""} onClick={() => setLook(i)}>{i + 1}</button>
              ))}
            </div>
            <h2>{said}</h2>
            <div className="tt-bar">
              <i className={bar > mark || (bar === mark && m.key !== "xgb") ? "up" : "down"} style={{ width: `${bar}%` }} />
              <u style={{ left: `${mark}%` }} />
              <span className={m.key === "iso" ? "l" : ""} style={{ left: m.key === "iso" ? 0 : `${mark}%` }}>{m.key === "iso" ? `Line: normal traffic, about ${DATA.usual} of 200` : "Past this line: attack"}</span>
            </div>
            <p className="tt-end">{over && <span className={flagged ? "atk" : "nrm"}>{flagged ? "Says: attack" : "Says: normal"}</span>}</p>
            {over && <Factors flow={flow} model={mi} />}
          </div>
        </div>
        <div className="tt-foot">
          <button type="button" className="tt-go" onClick={() => (tick < 0 ? setTick(0) : !over ? setTick(last) : open(run + 1, run + 1 < RUNS))}>
            {tick < 0 ? "Send it in" : !over ? "Skip to the answer" : run === RUNS - 1 ? "Compare all three" : a === 0 ? "Now a brand-new attack" : a === 1 ? "Now normal traffic" : `Next: ${MODELS[mi + 1].name}`}
          </button>
          <p>
            These are the first 10 of 200 real trees, showing up to 3 questions each. {over && "Click a number to look at that tree."}
          </p>
        </div>
    </>
  );
}
