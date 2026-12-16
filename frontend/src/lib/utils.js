export function getDifficultyBadgeClass(difficulty) {
  return (
    { easy: "badge-success", medium: "badge-warning", hard: "badge-error" }[difficulty.toLowerCase()] ||
    "badge-ghost"
  );
}
