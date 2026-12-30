// The agent a Claude session was started as (`claude --agent faelar`), or null. A prompt may talk about
// --agent too, so only a real argument counts.
const NAME = /^[A-Za-z0-9_-]+$/;
export function agentArg(argv) {
  for (const [i, arg] of (argv ?? []).entries()) {
    const name = arg === "--agent" ? argv[i + 1] : arg.startsWith("--agent=") ? arg.slice(8) : null;
    if (NAME.test(name ?? "")) return name;
  }
  return null;
}
// The same from `ps -o args=`, one process a line, where the arguments' edges are lost: --agent counts only while
// nothing but the program (and its script) and options, each with at most one value, come before it.
// An option's name starts with a letter: were its second dash allowed to count as name, each option would double the time.
export const agentIn = lines => /^\S+(?: \S*\/\S+)?(?: --?\w[\w-]*(?:[= ][^\s-]\S*)?)*? --agent[= ]([A-Za-z0-9_-]+)(?= |$)/m.exec(lines ?? "")?.[1] ?? null;
