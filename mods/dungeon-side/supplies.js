// Guild Hall: the party's Supplies, kept with the Treasury. Usage limits are global, so they're party
// gear, not character stats: the 5-hour limit is a pack of torches (a D&D torch burns one hour, so five
// of them light a five-hour delve), fresh at the short rest; the weekly limit is seven days of rations,
// restocked at the long rest. Fable's weekly limit would be diamonds, but Claude Code doesn't pass it to
// the status line yet.
export const SUPPLIES = [
  { id: "torches", name: "Torches", icon: "torch", stages: ["lit", "low", "out"], count: 5, used: "slots", reset: "rest", rest: "short rest", limit: "5-hour",
    low: "guttering", out: "torches out" },
  { id: "rations", name: "Rations", icon: "ration", stages: ["full", "half", "empty"], count: 7, used: "dice", reset: "longRest", rest: "long rest", limit: "weekly",
    low: "down to hardtack", out: "rations gone" },
];

// How full each item is (0..1), left to right, for the share of the limit still left (0..100).
// 90% of 5 torches: [1, 1, 1, 1, 0.5].
export const fills = (pct, count) => {
  const left = (Number(pct) || 0) / 100 * count;
  return Array.from({ length: count }, (_, k) => Math.max(0, Math.min(1, left - k)));
};

// The warning a supply row shows, or null while there's plenty: low once only the last item is left.
export const warning = (s, pct) => pct <= 0 ? s.out : pct <= 100 / s.count ? s.low : null;

// The picture for an item that's this full: whole from half up, then a stub (low torch, half-eaten ration)
// until it's gone. mods/dungeon-side/supplies/<icon>-<stage>.svg.
export const iconFor = (s, f) => `mods/dungeon-side/supplies/${s.icon}-${s.stages[f >= 0.5 ? 0 : f > 0 ? 1 : 2]}.svg`;
