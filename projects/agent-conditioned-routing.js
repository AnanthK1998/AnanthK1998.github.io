(() => {
  const demo = document.querySelector("#routing-demo");
  const canvas = demo.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const playButton = demo.querySelector(".routing-play");
  const routes = [...demo.querySelectorAll(".routing-paths button")];
  const proof = demo.querySelector("#routing-proof");
  const slider = demo.querySelector("#routing-layer");
  const layerNumber = demo.querySelector("#layer-number");
  const inspector = demo.querySelector(".routing-inspector");
  const expertHeading = inspector.querySelector(".expert-heading");
  const expertIds = inspector.querySelector(".expert-ids");
  const map = inspector.querySelector(".expert-map");
  const colors = routes.map(button => getComputedStyle(button).getPropertyValue("--route").trim());
  const explanations = [
    "Count one element at a time. An element in two sets contributes 2 − 1 = 1. An element in all three contributes 3 − 3 + 1 = 1. Summing over elements gives the size of the union.",
    "This run independently finds the same counting argument. Whether an element belongs to one, two, or three sets, its net contribution to the formula is exactly one.",
    "Split the Venn diagram into seven disjoint regions. Expand each set size and intersection in terms of those regions. Combining terms leaves each region exactly once.",
    "Treat A ∪ B as one set and C as the other. Apply the two-set formula, then expand both |A ∪ B| and |(A ∩ C) ∪ (B ∩ C)| with the same identity."
  ];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const layerCount = 40;
  const expertCount = 256;
  const sharedCount = 160;
  const privateCount = 24;
  const activeCount = 8;
  const layerTime = 650;
  const duration = layerCount * layerTime;
  let selectedAgent = 0;
  let inspectedLayer = -1;
  let elapsed = reducedMotion.matches ? duration : 0;
  let playing = !reducedMotion.matches;
  let visible = false;
  let frame = 0;
  let previousTime = null;
  let width = 0;
  let height = 0;
  let centers = [];

  // A repeatable schematic of one decoding step. Each layer has its own
  // eligibility partition, shared across the four views of that layer.
  let seed = 261037375;
  function shuffled(values) {
    const order = [...values];
    for (let i = order.length - 1; i > 0; i--) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  const ids = Array.from({ length: expertCount }, (_, i) => i);
  const layers = Array.from({ length: layerCount }, () => {
    const order = shuffled(ids);
    const owners = new Int8Array(expertCount).fill(-1);
    order.slice(sharedCount).forEach((id, i) => { owners[id] = Math.floor(i / privateCount); });
    const active = routes.map((_, agent) => {
      const eligible = order.filter(id => owners[id] === -1 || owners[id] === agent);
      const ranked = shuffled(eligible);
      // Reserve one private expert in the illustration and in the visible sample.
      const privateExpert = ranked.find(id => owners[id] === agent);
      const others = ranked.filter(id => id !== privateExpert).slice(0, activeCount - 1);
      return new Set([privateExpert, ...others]);
    });
    // Show the same eight example nodes in all four rows. Include two active
    // experts from each agent so every route can be followed at this scale.
    const sample = new Set();
    active.forEach(fired => {
      [...fired].filter(id => !sample.has(id)).slice(0, 2).forEach(id => sample.add(id));
    });
    return { owners, active, sample: [...sample].sort((a, b) => a - b) };
  });
  const cells = ids.map(() => map.appendChild(document.createElement("i")));
  const allocations = routes.map((button, agent) => {
    button.setAttribute("aria-label", "Inspect experts and proof for Agent " + (agent + 1));
    const counts = document.createElement("small");
    counts.className = "agent-allocation";
    return button.appendChild(counts);
  });

  function inspectLayer(layerIndex) {
    inspectedLayer = layerIndex;
    const layer = layers[layerIndex];
    const fired = layer.active[selectedAgent];
    slider.value = layerIndex + 1;
    slider.setAttribute("aria-valuetext", "Layer " + slider.value + " of " + layerCount);
    layerNumber.textContent = slider.value.padStart(2, "0") + " / " + layerCount;
    expertHeading.textContent = "Agent " + (selectedAgent + 1) + " · Layer " + slider.value;
    expertIds.textContent = "Expert IDs " + [...fired].sort((a, b) => a - b).join(", ");
    allocations.forEach((counts, agent) => {
      const shared = [...layer.active[agent]].filter(id => layer.owners[id] === -1).length;
      counts.textContent = shared + " shared · " + (activeCount - shared) + " private";
    });
    cells.forEach((cell, id) => {
      const masked = layer.owners[id] !== -1 && layer.owners[id] !== selectedAgent;
      cell.className = fired.has(id) ? "active" : masked ? "masked" : "";
    });
  }

  function selectRoute(index) {
    selectedAgent = index;
    routes.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    inspector.style.setProperty("--route", colors[index]);
    const button = routes[index];
    proof.querySelector("strong").textContent = button.querySelector("span").textContent +
      " · " + button.querySelector("strong").textContent;
    proof.querySelector("p").textContent = explanations[index];
    inspectLayer(Math.min(layerCount - 1, Math.floor(elapsed / layerTime)));
    draw();
  }

  function draw() {
    if (!width || !height) return;
    const current = Math.min(layerCount - 1, Math.floor(elapsed / layerTime));
    if (inspectedLayer !== current) inspectLayer(current);
    demo.classList.toggle("pass-complete", elapsed === duration);
    const phase = Math.min(1, elapsed / layerTime - current);
    const columns = width < 410 ? 4 : 5;
    const first = current - current % columns;
    const pitch = width / columns;
    const xAt = col => (col + .5) * pitch;
    const nodeSpacing = Math.min(7.4, (centers[1] - centers[0]) / 10);
    const yAt = (agent, node) => centers[agent] + (node - 3.5) * nodeSpacing;

    ctx.clearRect(0, 0, width, height);
    ctx.font = width < 410 ? "12px Consolas, monospace" : "14px Consolas, monospace";
    ctx.textAlign = "center";
    for (let col = 0; col < columns; col++) {
      const index = first + col;
      const x = xAt(col);
      const highlight = index === current;
      ctx.fillStyle = highlight ? "#85e7de16" : "#c7d9f206";
      const band = Math.min(pitch * .65, 48);
      ctx.fillRect(x - band / 2, 0, band, height);
      ctx.fillStyle = highlight ? "#a4fff3" : "#b0c0d1";
      const label = String(index + 1).padStart(2, "0");
      ctx.fillText((width < 410 ? "L" : "Layer ") + label, x, 18);
    }

    centers.forEach((center, agent) => {
      const color = colors[agent];
      for (let col = 0; col < columns; col++) {
        const index = first + col;
        const layer = layers[index];
        const x = xAt(col);
        const prevX = col ? xAt(col - 1) : 1;
        const fired = layer.active[agent];
        const priorSample = col ? layers[index - 1].sample : [];
        const priorFired = col ? layers[index - 1].active[agent] : null;
        const reached = index <= current;
        const inFlight = index === current;
        // Draw muted context paths first, then the paths carrying this agent's state.
        if (col) {
          ctx.beginPath();
          priorSample.forEach((_, i) => {
            for (const next of [i, (i * 3 + index) % layer.sample.length]) {
              ctx.moveTo(prevX, yAt(agent, i));
              ctx.lineTo(x, yAt(agent, next));
            }
          });
          ctx.lineWidth = .65;
          ctx.strokeStyle = "#8293ad24";
          ctx.stroke();
        }
        if (!reached) continue;
        const incoming = col
          ? priorSample.flatMap((id, i) => priorFired.has(id) ? [yAt(agent, i)] : [])
          : [center];
        layer.sample.forEach((id, i) => {
          if (!fired.has(id)) return;
          const y = yAt(agent, i);
          incoming.forEach(startY => {
            ctx.beginPath();
            ctx.moveTo(prevX, startY);
            ctx.lineTo(x, y);
            ctx.lineWidth = inFlight ? 1.65 : 1.15;
            ctx.strokeStyle = color + (inFlight ? "ca" : "78");
            ctx.stroke();
            if (inFlight && elapsed < duration) {
              const t = Math.min(1, phase * 1.35);
              ctx.beginPath();
              ctx.arc(prevX + (x - prevX) * t, startY + (y - startY) * t, 2.3, 0, Math.PI * 2);
              ctx.fillStyle = "#f4ffff";
              ctx.fill();
            }
          });
        });
      }

      for (let col = 0; col < columns; col++) {
        const index = first + col;
        const layer = layers[index];
        const x = xAt(col);
        layer.sample.forEach((id, i) => {
          const y = yAt(agent, i);
          const on = index <= current && layer.active[agent].has(id);
          const eligible = layer.owners[id] === -1 || layer.owners[id] === agent;
          if (on && index === current) {
            ctx.beginPath();
            ctx.arc(x, y, 5.7, 0, Math.PI * 2);
            ctx.fillStyle = color + "35";
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(x, y, on ? 3 : eligible ? 2 : 1.3, 0, Math.PI * 2);
          ctx.fillStyle = on ? color : eligible ? "#8194a9" : "#3d5067";
          ctx.fill();
        });
      }
    });
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    centers = routes.map(button => {
      const rect = button.getBoundingClientRect();
      return rect.top + rect.height / 2 - box.top;
    });
    draw();
  }

  function updateControl() {
    const label = playing ? "Pause" : elapsed === duration ? "Replay" : "Play";
    playButton.textContent = label;
    playButton.dataset.action = label.toLowerCase();
    playButton.setAttribute("aria-label", label + " routing animation");
  }

  function tick(now) {
    frame = 0;
    if (previousTime !== null) elapsed = Math.min(duration, elapsed + now - previousTime);
    previousTime = now;
    draw();
    if (elapsed < duration) {
      frame = requestAnimationFrame(tick);
    } else {
      playing = false;
      updateControl();
    }
  }

  function syncPlayback() {
    cancelAnimationFrame(frame);
    previousTime = null;
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
    updateControl();
  }

  playButton.addEventListener("click", () => {
    if (elapsed === duration) elapsed = 0;
    playing = !playing;
    syncPlayback();
    draw();
  });
  slider.addEventListener("input", () => {
    const layer = Number(slider.value);
    elapsed = layer === layerCount ? duration : (layer - .25) * layerTime;
    playing = false;
    syncPlayback();
    draw();
  });
  routes.forEach((button, i) => button.addEventListener("click", () => selectRoute(i)));
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      playing = false;
      elapsed = duration;
      syncPlayback();
      draw();
    }
  });
  document.addEventListener("visibilitychange", syncPlayback);

  demo.hidden = false;
  document.querySelector('.paper-links a[href="#routing-demo"]').hidden = false;
  selectRoute(0);
  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(demo);
})();
