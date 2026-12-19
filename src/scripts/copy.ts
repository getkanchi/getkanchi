/**
 * A copy button on each block of code in the docs and the changelog, and on the home page's
 * commands (elements with data-copy). It says "Copied" for two seconds, then goes back.
 */
const ICONS = `<svg class="idle" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.75"/><path d="M10.5 3.5v-.25A.75.75 0 0 0 9.75 2.5h-6.5a.75.75 0 0 0-.75.75v6.5c0 .41.34.75.75.75h.25"/></svg><svg class="done" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>`;

function button(text: () => string) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "copy";
  b.setAttribute("aria-label", "Copy");
  b.innerHTML = ICONS;
  let timer = 0;
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text());
    } catch {
      return;
    }
    b.dataset.done = "";
    b.setAttribute("aria-label", "Copied");
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      delete b.dataset.done;
      b.setAttribute("aria-label", "Copy");
    }, 2000);
  });
  return b;
}

// The button sits on a wrapper, so it stays put while a long line scrolls under it.
for (const pre of document.querySelectorAll<HTMLPreElement>(".prose pre")) {
  const block = document.createElement("div");
  block.className = "code";
  pre.before(block);
  block.append(
    pre,
    button(() => (pre.textContent ?? "").replace(/\n$/, "")),
  );
}
for (const el of document.querySelectorAll<HTMLElement>("[data-copy]")) {
  el.append(button(() => el.dataset.copy ?? ""));
}
