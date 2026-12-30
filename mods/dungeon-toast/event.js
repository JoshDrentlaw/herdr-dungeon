// A toast about a session as a game event. Herdr's own say "Claude Code finished" / "Claude Code needs you"; the
// title decides, not the level (a finished one isn't marked "success"). Any other toast about a session, such as
// a move that failed, keeps its own words. who: { name, quest: { id, title } } for the session it's about.
// Returns null for a toast that isn't such an event.
export function eventOf({ title = "", body = "", level } = {}, who) {
  const back = /\bfinished$/.test(title);
  if (!who || !(back || /\bneeds you$/.test(title))) return null;
  return {
    title: `${who.name} ${back ? "returns from the quest" : "calls for aid"}`,
    body: who.quest ? [who.quest.id, who.quest.title].filter(Boolean).join(" · ") : body,
    level: back ? "success" : level === "error" ? "error" : "warning",
  };
}
