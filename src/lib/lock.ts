/**
 * One writer at a time for a file several commands may write: the agents of one wave, and the sessions of one person that share
 * a repo or a product's knowledge folder. The others wait; a lock whose command was killed is taken over.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

interface Holder { pid?: number; host?: string; cmd?: string }
const holder = (lock: string): Holder => {
  try { return JSON.parse(fs.readFileSync(path.join(lock, "holder.json"), "utf8")); } catch { return {}; }
};
const HOST = `${os.hostname()} ${process.platform}`; // a process ID means nothing on another machine, in a container or across WSL
const dead = (h: Holder): boolean => {
  if (h.host !== HOST || !h.pid) return false;
  try { process.kill(h.pid, 0); return false; } catch (e) { return (e as NodeJS.ErrnoException).code === "ESRCH"; }
};
/** What a command throws when the lock stays held. */
export class Held extends Error {}

function take(lock: string, cmd: string, tool: string, wait: number): void {
  for (const end = Date.now() + wait; ;) {
    try { fs.mkdirSync(lock); break; }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; }
    const h = holder(lock);
    if (dead(h)) { // its command was killed: set the lock aside, unless someone else has just done so
      const aside = `${lock}.${process.pid}`;
      try { fs.renameSync(lock, aside); } catch { continue; }
      if (holder(aside).pid !== h.pid) try { fs.renameSync(aside, lock); } catch { /* a third one has it by now */ }
      fs.rmSync(aside, { recursive: true, force: true });
      continue;
    }
    if (Date.now() > end) {
      throw new Held(`${lock} is held${h.cmd ? ` by \`${tool} ${h.cmd}\` (process ${h.pid} on ${h.host})` : ""}. Run the command again when that one has ended; ` +
        `if no \`${tool}\` command is running any more, delete that folder first`);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 + Math.random() * 100);
  }
  fs.writeFileSync(path.join(lock, "holder.json"), JSON.stringify({ pid: process.pid, host: HOST, cmd }));
}
/** Runs `work` while this command alone holds the lock folder. Ctrl-C stops the running child, and the lock still goes. */
export function locked<T>(lock: string, cmd: string, tool: string, work: () => T, wait = 5000): T { // a command takes well under a second
  take(lock, cmd, tool, wait);
  const stay = (): void => { /* the work ends first, then the lock goes */ };
  process.on("SIGINT", stay);
  try { return work(); }
  finally { fs.rmSync(lock, { recursive: true, force: true }); process.off("SIGINT", stay); }
}
