(function () {
  "use strict";
  const D = window.S2V;
  const $ = (s, r) => (r || document).querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const KEYS = ["baseline", "aug", "adv", "augadv"];
  const COLOR = { baseline: "var(--s1)", aug: "var(--s2)", adv: "var(--s3)", augadv: "var(--s4)" };
  const f1 = (x) => x.toFixed(1);
  const pm = (o) => f1(o.mean) + " ± " + f1(o.std);

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(w, h, parent) {
    const s = el("svg", { viewBox: "0 0 " + w + " " + h, role: "img" }, null);
    parent.innerHTML = "";
    parent.appendChild(s);
    return s;
  }
  function text(parent, x, y, str, o) {
    const t = el("text", Object.assign({ x: x, y: y }, o || {}), parent);
    t.textContent = str;
    return t;
  }
  const tip = $("#tip");
  function showTip(ev, html) {
    tip.innerHTML = html;
    tip.style.opacity = 1;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const short = (c) => (c === "space" ? "spc" : c);
  const hideTip = () => (tip.style.opacity = 0);
  function hover(node, htmlFn) {
    node.addEventListener("mousemove", (e) => showTip(e, htmlFn()));
    node.addEventListener("mouseleave", hideTip);
    node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); showTip({ clientX: r.right, clientY: r.top }, htmlFn()); });
    node.addEventListener("blur", hideTip);
  }
  const seq = (t) => "color-mix(in srgb, var(--seq) " + Math.round(Math.max(0, Math.min(1, t)) * 100) + "%, var(--surface))";
  function table(headers, rows) {
    return '<table class="tbl"><tr>' + headers.map((h) => "<th>" + h + "</th>").join("") + "</tr>" +
      rows.map((r) => "<tr>" + r.map((c, i) => '<td class="' + (i ? "n" : "") + '">' + c + "</td>").join("") + "</tr>").join("") + "</table>";
  }
  const V = D.variants;

  /* theme */
  $("#theme").addEventListener("click", () => {
    const r = document.documentElement;
    const dark = r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    r.dataset.theme = dark ? "light" : "dark";
  });

  /* hero stats and inline numbers */
  const b = V.baseline;
  const split = {};
  D.split_table.forEach((r) => (split[r.name] = r));
  const stats = [
    ["old", "99.15 %", "Original claim: random split of near-duplicate frames"],
    ["", f1(split["random / raw"].acc.mean) + " %", "Same model, random split, reproduced"],
    ["", f1(b.block_acc.mean) + " %", "Leakage-aware block split, 3 seeds"],
    ["", f1(b.clean.external_5signers.mean) + " %", "5 other signers (n = " + D.n.external.toLocaleString() + ")"],
    ["", f1(b.clean.webcam_onelight.mean) + "–" + f1(b.clean.webcam_threelights.mean) + " %", "Own webcam, one person, two lighting set-ups"],
    ["", f1(b.pgd_linf["0.01"].mean) + " → " + f1(V.adv.pgd_linf["0.01"].mean) + " %", "Under PGD (ε = 0.01): baseline → adversarial training"],
  ];
  $("#stats").innerHTML = stats.map((s) => '<div class="stat ' + s[0] + '"><b>' + s[1] + "</b><span>" + s[2] + "</span></div>").join("");
  const setv = (k, t) => { const n = $('.v[data-k="' + k + '"]'); if (n) n.textContent = t; };
  setv("block", f1(b.block_acc.mean) + " ± " + f1(b.block_acc.std) + " %");
  setv("ext", f1(b.clean.external_5signers.mean) + " %");
  setv("web", f1(b.clean.webcam_onelight.mean) + "–" + f1(b.clean.webcam_threelights.mean) + " %");
  setv("pgd0", f1(b.pgd_linf["0.01"].mean) + " %");
  setv("pgd1", f1(V.adv.pgd_linf["0.01"].mean) + " %");
  $("#gap").textContent = f1(D.gap100) + " % with gap 100 vs " + f1(b.block_acc.values[0]) + " % with gap 25";

  /* variants and legend */
  const desc = {
    baseline: "Same CNN, raw landmarks, no defence.",
    aug: "Random roll ±30°, tilt ±20°, scale ±15 %, shift ±0.1, jitter σ=0.005 about the wrist.",
    adv: "PGD adversarial training, L∞ ε = 0.01, 5 steps, random start.",
    augadv: "Both. This is the model shipped in the app (seed 42).",
  };
  $("#variantlist").innerHTML = KEYS.map((k) => '<div style="border-left-color:' + COLOR[k] + '"><b>' + V[k].label + "</b>" + desc[k] + "</div>").join("");
  $("#legend").innerHTML = KEYS.map((k) => '<span><i style="background:' + COLOR[k] + '"></i>' + V[k].label + "</span>").join("");

  /* 1. held-out grouped bars */
  const SETS = [["kaggle_block_test", "Kaggle block-test"], ["external_5signers", "5 other signers"], ["webcam_onelight", "Own webcam, 1 light"], ["webcam_threelights", "Own webcam, 3 lights"]];
  (function () {
    const W = 760, H = 330, L = 44, R = 12, T = 12, B = 44;
    const s = svg(W, H, $("#c-heldout"));
    s.setAttribute("aria-label", "Grouped bar chart of clean accuracy per test set and model variant");
    const y = (v) => T + (H - T - B) * (1 - v / 100);
    for (let v = 0; v <= 100; v += 20) {
      el("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }, s);
      text(s, L - 6, y(v) + 4, v + "%", { "text-anchor": "end" });
    }
    const gw = (W - L - R) / SETS.length, bw = Math.min(30, (gw - 28) / 4);
    SETS.forEach((st, gi) => {
      const key = st[0], name = st[1];
      const x0 = L + gi * gw + (gw - (bw + 2) * 4 + 2) / 2;
      KEYS.forEach((k, i) => {
        const o = V[k].clean[key], x = x0 + i * (bw + 2), top = y(o.mean);
        const r = el("rect", { x: x, y: top, width: bw, height: y(0) - top, rx: 3, fill: COLOR[k], tabindex: 0 }, s);
        hover(r, () => "<b>" + V[k].label + "</b><br>" + name + "<br>" + pm(o) + " %<br>seeds: " + o.values.map(f1).join(", "));
        text(s, x + bw / 2, top - 4, f1(o.mean), { "text-anchor": "middle", class: "lbl", style: "font-size:10px" });
      });
      text(s, L + gi * gw + gw / 2, H - 16, name, { "text-anchor": "middle", class: "lbl" });
    });
    el("line", { class: "ax", x1: L, x2: W - R, y1: y(0), y2: y(0) }, s);
    $("#t-heldout").innerHTML = table(["Model"].concat(SETS.map((x) => x[1])), KEYS.map((k) => [V[k].label].concat(SETS.map((x) => pm(V[k].clean[x[0]])))));
  })();

  /* 2. attack lines */
  const AT = {
    pgd_linf: "PGD-AT was trained at ε = 0.01. It keeps about 71 % at twice that budget but is not robust at large budgets (about 10–12 % at ε = 0.05); the undefended model is near zero. Only PGD-20 was used: this is evidence against gradient masking, not proof.",
    fgsm: "FGSM is weaker than PGD at every ε (as it should be), a sanity check against gradient masking.",
    pgd_l2: "L2 results agree with L∞: adversarial training helps, augmentation does not.",
  };
  let attack = "pgd_linf";
  function drawAttack() {
    const eps = Object.keys(V.baseline[attack]);
    const W = 760, H = 330, L = 44, R = 150, T = 14, B = 44;
    const s = svg(W, H, $("#c-attack"));
    s.setAttribute("aria-label", "Line chart of accuracy under attack versus epsilon");
    const x = (i) => L + ((W - L - R) * i) / (eps.length - 1), y = (v) => T + (H - T - B) * (1 - v / 100);
    for (let v = 0; v <= 100; v += 20) {
      el("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }, s);
      text(s, L - 6, y(v) + 4, v + "%", { "text-anchor": "end" });
    }
    eps.forEach((e, i) => text(s, x(i), H - 24, e, { "text-anchor": "middle" }));
    text(s, L + (W - L - R) / 2, H - 6, "ε (evenly spaced, not to scale)", { "text-anchor": "middle" });
    const ends = [];
    KEYS.forEach((k) => {
      const pts = eps.map((e, i) => [x(i), y(V[k][attack][e].mean)]);
      el("polyline", { points: pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: COLOR[k], "stroke-width": 2, "stroke-linejoin": "round" }, s);
      ends.push([k, pts[pts.length - 1][1]]);
    });
    ends.sort((a, c) => a[1] - c[1]);
    let last = -99;
    ends.forEach((e) => { const ly = Math.max(e[1], last + 17); last = ly; text(s, W - R + 12, ly + 4, V[e[0]].label.replace(" (shipped)", ""), { class: "lbl", style: "font-size:11px" }); });
    KEYS.forEach((k) => eps.forEach((e, i) => el("circle", { cx: x(i), cy: y(V[k][attack][e].mean), r: 3, fill: COLOR[k], "pointer-events": "none" }, s)));
    eps.forEach((e, i) => {
      const hit = el("rect", { x: x(i) - 24, y: T, width: 48, height: H - T - B, fill: "transparent", tabindex: 0 }, s);
      const dots = KEYS.map((k) => el("circle", { cx: x(i), cy: y(V[k][attack][e].mean), r: 5.5, fill: COLOR[k], stroke: "var(--surface)", "stroke-width": 2, opacity: 0, "pointer-events": "none" }, s));
      const on = (v) => dots.forEach((d) => d.setAttribute("opacity", v));
      hit.addEventListener("mouseenter", () => on(1)); hit.addEventListener("mouseleave", () => on(0));
      hit.addEventListener("focus", () => on(1)); hit.addEventListener("blur", () => on(0));
      hover(hit, () => "<b>ε = " + e + "</b><br>" + KEYS.map((k) => V[k].label.replace(" (shipped)", "") + ": " + pm(V[k][attack][e]) + " %").join("<br>"));
    });
    $("#attack-note").textContent = AT[attack];
    $("#t-attack").innerHTML = table(["Model"].concat(eps.map((e) => "ε=" + e)), KEYS.map((k) => [V[k].label].concat(eps.map((e) => pm(V[k][attack][e])))));
  }
  document.querySelectorAll("#attack-tabs button").forEach((bt) => bt.addEventListener("click", () => {
    document.querySelectorAll("#attack-tabs button").forEach((x) => x.classList.remove("on"));
    bt.classList.add("on"); attack = bt.dataset.a; drawAttack();
  }));
  drawAttack();

  /* 3. natural perturbations */
  (function () {
    const names = Object.keys(V.baseline.natural);
    const nice = (n) => {
      let m;
      if ((m = n.match(/^rot_inplane_(\d+)$/))) return "In-plane rotation " + m[1] + "°";
      if ((m = n.match(/^tilt_(\d+)$/))) return "Tilt " + m[1] + "°";
      if ((m = n.match(/^jitter_(.+)$/))) return "Jitter σ = " + m[1];
      if ((m = n.match(/^scale_(.+)$/))) return "Scale × " + m[1];
      if ((m = n.match(/^shift_(.+)$/))) return "Shift " + m[1];
      if (n === "drop_3_landmarks") return "3 landmarks dropped";
      return n;
    };
    let h = '<div class="heat"><table class="tbl hm"><tr><th>Perturbation</th>' + KEYS.map((k) => '<th style="border-bottom:4px solid ' + COLOR[k] + '">' + V[k].label.replace(" (shipped)", "") + "</th>").join("") + "</tr>";
    names.forEach((n) => {
      h += '<tr><td class="r">' + nice(n) + "</td>" + KEYS.map((k) => {
        const o = V[k].natural[n], t = (o.mean - 30) / 70;
        return '<td class="s" data-k="' + k + '" data-n="' + n + '" style="background:' + seq(t) + ";color:" + (t > 0.55 ? "#fff" : "var(--ink)") + '">' + f1(o.mean) + "</td>";
      }).join("") + "</tr>";
    });
    $("#c-natural").innerHTML = h + "</table></div>";
    document.querySelectorAll("#c-natural td.s").forEach((td) => hover(td, () => {
      const o = V[td.dataset.k].natural[td.dataset.n];
      return "<b>" + V[td.dataset.k].label + "</b><br>" + nice(td.dataset.n) + "<br>" + pm(o) + " %<br>seeds: " + o.values.map(f1).join(", ");
    }));
  })();

  /* 4. split table */
  $("#c-split").innerHTML = table(["Split / landmarks", "Test accuracy (mean ± std, 3 seeds)", "Train", "Test"],
    D.split_table.map((r) => [r.name, pm(r.acc) + " %", r.n_train.toLocaleString(), r.n_test.toLocaleString()])) +
    '<p class="note">The random split (the original protocol) scores about two points higher than the block split, consistent with leakage from near-duplicate frames; this was not isolated further. Normalising landmarks (wrist-centred, scale-normalised) gave no reliable gain on the Kaggle test and was clearly worse on the webcam sets in the single-seed check, so raw landmarks are used. Std is the population std over 3 seeds.</p>';

  /* heatmaps */
  let cmKey = "baseline";
  function drawCM() {
    const C = D.classes, N = C.length, cm = D.confusion[cmKey];
    const cell = 20, L = 46, T = 30, W = L + N * cell + 10, H = T + N * cell + 30;
    const s = svg(W, H, $("#c-cm"));
    s.setAttribute("aria-label", "Confusion matrix heatmap");
    cm.forEach((row, i) => {
      const tot = row.reduce((a, c) => a + c, 0) || 1;
      row.forEach((v, j) => {
        const p = v / tot;
        const r = el("rect", { x: L + j * cell, y: T + i * cell, width: cell - 1, height: cell - 1, fill: seq(Math.sqrt(p)), rx: 2 }, s);
        hover(r, () => "True <b>" + C[i] + "</b> → predicted <b>" + C[j] + "</b><br>" + v + " of " + tot + " (" + (p * 100).toFixed(1) + " %)");
      });
      text(s, L - 5, T + i * cell + cell / 2 + 3, short(C[i]), { "text-anchor": "end", style: "font-size:10px" });
      text(s, L + i * cell + cell / 2, T - 6, short(C[i]), { "text-anchor": "middle", style: "font-size:10px" });
    });
    text(s, L + (N * cell) / 2, H - 8, "Predicted", { "text-anchor": "middle" });
    const t = text(s, 10, T + (N * cell) / 2, "True", { "text-anchor": "middle" });
    t.setAttribute("transform", "rotate(-90 10 " + (T + (N * cell) / 2) + ")");
  }
  document.querySelectorAll("#cm-tabs button").forEach((bt) => bt.addEventListener("click", () => {
    document.querySelectorAll("#cm-tabs button").forEach((x) => x.classList.remove("on"));
    bt.classList.add("on"); cmKey = bt.dataset.m; drawCM();
  }));
  drawCM();

  (function () {
    const C = D.classes, rows = Object.keys(D.recall);
    const cell = 24, L = 150, T = 26, W = L + C.length * cell + 10, H = T + rows.length * cell + 12;
    const s = svg(W, H, $("#c-recall"));
    s.setAttribute("aria-label", "Per-letter recall heatmap for each test set");
    C.forEach((c, j) => text(s, L + j * cell + cell / 2, T - 8, short(c), { "text-anchor": "middle", style: "font-size:10px" }));
    rows.forEach((name, i) => {
      text(s, L - 8, T + i * cell + cell / 2 + 4, name, { "text-anchor": "end", class: "lbl", style: "font-size:11px" });
      D.recall[name].forEach((v, j) => {
        if (v === null) return;
        const r = el("rect", { x: L + j * cell, y: T + i * cell, width: cell - 2, height: cell - 2, rx: 3, fill: seq(v / 100) }, s);
        hover(r, () => "<b>" + name + "</b><br>letter <b>" + C[j] + "</b>: recall " + v.toFixed(0) + " %");
        if (v === 0) text(s, L + j * cell + (cell - 2) / 2, T + i * cell + cell / 2 + 3, "0", { "text-anchor": "middle", class: "lbl", style: "font-size:9px", "pointer-events": "none" });
      });
    });
  })();
})();
