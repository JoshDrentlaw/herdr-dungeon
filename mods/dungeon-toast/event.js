// A toast about a session as a game event. Herdr's own say "Claude Code finished" / "Claude Code needs you" and
// don't mark a finished one as "success", so the title decides, and the level only when the title says neither.
// who: { name, quest: { id, title } } for the session it's about. Returns null for a toast that isn't such an event.
export function eventOf({ title = "", body = "", level } = {}, who) {
  const back = /\bfinished$/.test(title) || (level === "success" && !/\bneeds you$/.test(title));
  const aid = !back && (/\bneeds you$/.test(title) || level === "warning" || level === "error");
  if (!who || !(back || aid)) return null;
  return {
    title: `${who.name} ${back ? "returns from the quest" : "calls for aid"}`,
    body: who.quest ? [who.quest.id, who.quest.title].filter(Boolean).join(" · ") : body,
    level: back ? "success" : level === "error" ? "error" : "warning",
  };
}
