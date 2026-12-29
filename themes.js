(() => {
  const panels = [...document.querySelectorAll("[data-theme]")];
  if (!panels.length) return;

  const monday = Date.UTC(2026, 11, 28);
  const weekLength = 7 * 24 * 60 * 60 * 1_000;
  const format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  const date = document.getElementById("theme-date");
  const currentWeek = () => Math.floor((Date.now() - monday) / weekLength);
  let previewWeek = null;

  function render() {
    const liveWeek = currentWeek();
    const week = previewWeek ?? liveWeek;
    const index = ((week % panels.length) + panels.length) % panels.length;
    const start = new Date(monday + week * weekLength);
    for (const [position, panel] of panels.entries()) panel.hidden = position !== index;
    date.dateTime = start.toISOString().slice(0, 10);
    date.textContent = (week === liveWeek ? "Week of " : "Preview · week of ") + format.format(start);
  }

  function preview(step) {
    previewWeek = (previewWeek ?? currentWeek()) + step;
    if (previewWeek === currentWeek()) previewWeek = null;
    render();
  }

  document.getElementById("theme-previous").addEventListener("click", () => preview(-1));
  document.getElementById("theme-next").addEventListener("click", () => preview(1));
  document.getElementById("theme-navigation").hidden = false;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) render();
  });
  render();
})();
