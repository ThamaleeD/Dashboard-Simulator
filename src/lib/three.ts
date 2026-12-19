// Results of the three models (made by scripts/three_*.py). Dots are real connections,
// sampled so their shares match the full data; printed numbers use the full data.
import raw from "@/data/three.json";
import type { Family } from "./data";

export type Split = { missed: number; fa: number };
export type Push = [feature: string, value: number | string, push: number];
export interface Flow { id: number; attack: string; flag: number[]; shap: Push[][] }
export type View = "all" | Family;
interface Data {
  stages: number[];
  totals: Record<"train" | "test", { attacks: number; normal: number }>;
  models: Record<"xgb" | "rf" | "iso", { train: Split[]; test: Split }>;
  types: { attack: string; family: Family; seen: boolean; n: number; missed: number[] }[];
  missedByAll: number;
  train: [number, string[]][];
  flows: Flow[];
  views: Record<View, number[]>;
}
export const T = raw as unknown as Data;
export const MODELS = [
  { key: "xgb" as const, name: "XGBoost", how: "It builds small decision trees one after another. Each new tree fixes mistakes the earlier ones made." },
  { key: "rf" as const, name: "Random Forest", how: "It builds many separate decision trees and lets them vote." },
  { key: "iso" as const, name: "Isolation Forest", how: "It studies normal traffic only, then flags anything that looks strange. Nobody shows it an attack." },
];
export const TYPE = Object.fromEntries(T.types.map((t) => [t.attack, t]));

const pctv = (v: number) => `${Math.round(v * 100)}%`;
const num = (v: number) => v.toLocaleString("en-US");
const yes = (v: number) => (v ? "yes" : "no");
const bytes = (v: number) => `${num(v)} bytes`;
const SERVICES: Record<string, string> = {
  http: "web (HTTP)", smtp: "email (SMTP)", pop_3: "email (POP3)", imap4: "email (IMAP)", ftp: "file transfer (FTP)", ftp_data: "file transfer (FTP data)",
  telnet: "remote login (telnet)", domain_u: "name lookup (DNS)", ecr_i: "ping reply", eco_i: "ping request", private: "private, unnamed", other: "unlisted",
};
const ENDS: Record<string, string> = { SF: "finished normally", REJ: "refused", S0: "never answered", RSTR: "cut off by the receiver", RSTO: "cut off by the sender" };
const F: Record<string, [string, (v: never) => string]> = {
  src_bytes: ["Data sent", bytes],
  dst_bytes: ["Data sent back", bytes],
  service: ["Service used", (v: string) => SERVICES[v] ?? v.replace(/_/g, " ")],
  flag: ["How it ended", (v: string) => ENDS[v] ?? `code ${v}`],
  protocol_type: ["Protocol", (v: string) => v.toUpperCase()],
  duration: ["Length", (v: number) => `${num(v)} seconds`],
  logged_in: ["Logged in", yes],
  is_guest_login: ["Guest login", yes],
  root_shell: ["Got administrator access", yes],
  count: ["Connections to this computer, last 2 seconds", num],
  srv_count: ["Connections to this service, last 2 seconds", num],
  land: ["Same sender and receiver", yes],
  is_host_login: ["Administrator login", yes],
  su_attempted: ["Tried to become administrator", yes],
  urgent: ["Urgent messages", num],
  hot: ["Sensitive actions", num],
  num_compromised: ["Signs of a compromised system", num],
  num_file_creations: ["Files created", num],
  num_failed_logins: ["Failed logins", num],
  num_root: ["Administrator actions", num],
  num_access_files: ["Protected files opened", num],
  num_shells: ["Command prompts opened", num],
  wrong_fragment: ["Broken pieces of data", num],
  same_srv_rate: ["Recent connections using the same service", pctv],
  diff_srv_rate: ["Recent connections using other services", pctv],
  srv_diff_host_rate: ["Recent connections to other computers", pctv],
  serror_rate: ["Recent connections never completed", pctv],
  srv_serror_rate: ["Same-service connections never completed", pctv],
  rerror_rate: ["Recent connections refused", pctv],
  srv_rerror_rate: ["Same-service connections refused", pctv],
  dst_host_count: ["Connections in this computer's recent history", num],
  dst_host_srv_count: ["Times this service was used in recent history", num],
  dst_host_same_srv_rate: ["History: same service", pctv],
  dst_host_diff_srv_rate: ["History: other services", pctv],
  dst_host_same_src_port_rate: ["History: same source port", pctv],
  dst_host_srv_diff_host_rate: ["History: from other computers", pctv],
  dst_host_serror_rate: ["History: never completed", pctv],
  dst_host_srv_serror_rate: ["History, same service: never completed", pctv],
  dst_host_rerror_rate: ["History: refused", pctv],
  dst_host_srv_rerror_rate: ["History, same service: refused", pctv],
};
export const clue = (f: string, v: number | string): [string, string] => (F[f] ? [F[f][0], F[f][1](v as never)] : [f, String(v)]);
export const clueName = (f: string) => F[f]?.[0] ?? f;
