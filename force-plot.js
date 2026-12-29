"use strict";

function forceElement(tag, attributes, content) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (content !== undefined) element.textContent = content;
  return element;
}

function signedShap(value) {
  if (Math.abs(value) < 0.00005) return "0.0000";
  return `${value > 0 ? "+" : "−"}${Math.abs(value).toFixed(4)}`;
}

function renderForcePlot(svg, entries, baseline, prediction) {
  const up = entries.filter(entry => entry.shap > 0);
  const down = entries.filter(entry => entry.shap < 0);
  const low = Math.min(baseline, prediction - up.reduce((sum, entry) => sum + entry.shap, 0));
  const high = Math.max(baseline, prediction - down.reduce((sum, entry) => sum + entry.shap, 0));
  const padding = Math.max((high - low) * 0.08, 0.04);
  const min = low - padding;
  const max = high + padding;
  const x = value => 36 + 828 * (value - min) / (max - min);
  const content = forceElement("g", {});
  const line = (x1, y1, x2, y2, className) => forceElement("line", { x1, y1, x2, y2, class: className });
  content.append(line(36, 86, 864, 86, "force-axis"));
  for (let i = 0; i <= 4; i++) {
    const tick = min + (max - min) * i / 4;
    const at = x(tick);
    content.append(
      line(at, 19, at, 86, "force-grid"),
      line(at, 86, at, 91, "force-axis"),
      forceElement("text", { x: at, y: 108, class: "force-tick", "text-anchor": "middle" }, tick.toFixed(2)),
    );
  }

  for (const group of [up, down]) {
    let cursor = prediction;
    for (const entry of group) {
      const edge = cursor - entry.shap;
      const left = x(Math.min(cursor, edge));
      const right = x(Math.max(cursor, edge));
      const width = right - left;
      const arrow = Math.min(7, width * 0.25);
      const points = entry.shap > 0
        ? `${left},35 ${right - arrow},35 ${right},49 ${right - arrow},63 ${left},63 ${left + arrow},49`
        : `${left},49 ${left + arrow},35 ${right},35 ${right - arrow},49 ${right},63 ${left + arrow},63`;
      const color = entry.shap > 0 ? "positive" : "negative";
      const segment = forceElement("polygon", { points, class: `force-${color}` });
      segment.append(forceElement("title", {}, `${entry.label} ${entry.raw} · SHAP ${signedShap(entry.shap)}`));
      content.append(segment);
      if (width >= Math.max(28, entry.code.length * 8 + 10)) {
        content.append(forceElement("text", { x: (left + right) / 2, y: 53, class: "force-feature", "text-anchor": "middle" }, entry.code));
      }
      cursor = edge;
    }
  }

  content.append(
    line(x(baseline), 16, x(baseline), 32, "force-baseline"),
    line(x(baseline), 66, x(baseline), 80, "force-baseline"),
    line(x(prediction), 23, x(prediction), 75, "force-prediction"),
  );
  svg.replaceChildren(svg.querySelector("title"), content);
}
