// ── Layout ──
const bubbleContainer = document.getElementById("bubble-chart");
const rect = bubbleContainer.getBoundingClientRect();
let width = rect.width;
let height = rect.height;

const svg = d3
  .select("#bubble-chart")
  .append("svg")
  .attr("width", width)
  .attr("height", height);

// ── Scales ──
const colorScale = d3
  .scaleSequential((t) =>
    d3.interpolateRgbBasis([
      "#2a6e9e",
      "#4a9ec8",
      "#7ac8b8",
      "#c8d868",
      "#e8a848",
      "#e87840",
      "#e84848",
    ])(t)
  )
  .domain([1, 20]);

const radiusScale = d3.scaleSqrt().domain([1, 30]).range([20, 70]);

// ── Simulation ──
const simulation = d3
  .forceSimulation()
  .force("center", d3.forceCenter(width / 2, height / 2))
  .force("charge", d3.forceManyBody().strength(8))
  .force(
    "collide",
    d3.forceCollide((d) => radiusScale(d.count) + 4).strength(0.85)
  )
  .force("x", d3.forceX(width / 2).strength(0.08))
  .force("y", d3.forceY(height / 2).strength(0.08))
  .alphaDecay(0.02)
  .on("tick", () => {
    // Clamp positions to keep bubbles in bounds
    const pad = 10;
    nodes.forEach((d) => {
      const r = radiusScale(d.count);
      d.x = Math.max(r + pad, Math.min(width - r - pad, d.x));
      d.y = Math.max(r + pad, Math.min(height - r - pad, d.y));
    });
    svg
      .selectAll(".bubble-group")
      .attr("transform", (d) => `translate(${d.x},${d.y})`);
  });

let nodes = [];
let previousArticles = [];

// ── DOM refs ──
const statusEl = document.getElementById("status");
const tooltipEl = document.getElementById("tooltip");
const articleCountEl = document.getElementById("article-count");
const legendMinEl = document.getElementById("legend-min");
const legendMaxEl = document.getElementById("legend-max");

// ── Render bubbles (called once per data update, NOT per tick) ──
function renderBubbles() {
  const groups = svg.selectAll(".bubble-group").data(nodes, (d) => d.title);

  // EXIT
  groups.exit().remove();

  // ENTER
  const enter = groups
    .enter()
    .append("g")
    .attr("class", "bubble-group")
    .attr("transform", (d) => `translate(${d.x},${d.y})`)
    .style("opacity", 0);

  enter
    .append("circle")
    .attr("class", "bubble-circle")
    .attr("r", (d) => radiusScale(d.count))
    .attr("fill", (d) => colorScale(d.count))
    .attr("stroke", (d) => {
      const c = d3.color(colorScale(d.count));
      return c ? c.brighter(0.6) : "#fff";
    })
    .attr("stroke-width", 1.5)
    .attr("stroke-opacity", 0.5);

  enter
    .append("text")
    .attr("class", "bubble-label")
    .attr("dy", "-0.3em")
    .text((d) => smartTruncate(d.title, radiusScale(d.count)))
    .style(
      "font-size",
      (d) => `${Math.max(10, radiusScale(d.count) / 4.5)}px`
    );

  enter
    .append("text")
    .attr("class", "bubble-count")
    .attr("dy", "1.1em")
    .text((d) => `${d.count} edits`)
    .style(
      "font-size",
      (d) => `${Math.max(9, radiusScale(d.count) / 5.5)}px`
    );

  enter.style("opacity", 1);

  // Mouse events
  enter
    .style("cursor", "pointer")
    .on("mouseenter", (event, d) => showTooltip(event, d))
    .on("mousemove", (event) => moveTooltip(event))
    .on("mouseleave", () => hideTooltip())
    .on("click", (event, d) => {
      const url = "https://en.wikipedia.org/wiki/" + encodeURIComponent(d.title.replace(/ /g, "_"));
      window.open(url, "_blank");
    });

  // UPDATE existing
  const update = groups;

  update
    .select(".bubble-circle")
    .attr("fill", (d) => colorScale(d.count))
    .attr("stroke", (d) => {
      const c = d3.color(colorScale(d.count));
      return c ? c.brighter(0.6) : "#fff";
    })
    .attr("r", (d) => radiusScale(d.count));

  update
    .select(".bubble-label")
    .text((d) => smartTruncate(d.title, radiusScale(d.count)))
    .style(
      "font-size",
      (d) => `${Math.max(10, radiusScale(d.count) / 4.5)}px`
    );

  update
    .select(".bubble-count")
    .text((d) => `${d.count} edits`)
    .style(
      "font-size",
      (d) => `${Math.max(9, radiusScale(d.count) / 5.5)}px`
    );
}

function smartTruncate(text, radius) {
  const charWidth = 5;
  const maxWidth = radius * 1.8;
  const maxChars = Math.max(6, Math.floor(maxWidth / charWidth));
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1).trimEnd() + "…";
}

// ── Tooltip ──
function showTooltip(event, d) {
  tooltipEl.innerHTML = `
    <div class="tooltip__title">${d.title}</div>
    <div class="tooltip__stat"><strong>${d.count}</strong> edits in current window</div>
  `;
  tooltipEl.classList.add("visible");
  moveTooltip(event);
}

function moveTooltip(event) {
  const x = event.clientX + 16;
  const y = event.clientY - 10;
  tooltipEl.style.left = `${Math.min(x, window.innerWidth - 320)}px`;
  tooltipEl.style.top = `${Math.min(y, window.innerHeight - 60)}px`;
}

function hideTooltip() {
  tooltipEl.classList.remove("visible");
}

// ── Bar Chart ──
function updateBarChart(articles) {
  const container = document.getElementById("bar-chart");
  const top15 = articles.slice(0, 15);
  const maxCount = top15.length > 0 ? top15[0].count : 1;

  container.innerHTML = top15
    .map((a, i) => {
      const pct = (a.count / maxCount) * 100;
      const color = colorScale(a.count);
      const wikiUrl = "https://en.wikipedia.org/wiki/" + encodeURIComponent(a.title.replace(/ /g, "_"));
      return `
      <a class="bar-row" href="${wikiUrl}" target="_blank" rel="noopener">
        <div class="bar-top">
          <span class="bar-rank">${i + 1}</span>
          <span class="bar-name">${a.title}</span>
          <span class="bar-count">${a.count}</span>
        </div>
        <div class="bar-bottom">
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%; background:${color};"></div>
          </div>
        </div>
      </a>`;
    })
    .join("");
}

// ── Live Feed (last 5 edits as a queue) ──
const feedQueue = [];
let feedGeneration = 0;

function makeFeedEl(item, animate) {
  const wikiUrl = "https://en.wikipedia.org/wiki/" + encodeURIComponent(item.title.replace(/ /g, "_"));
  const timeStr = item.time.toLocaleTimeString();
  const a = document.createElement("a");
  a.className = "feed-item" + (animate ? " feed-new" : "");
  a.href = wikiUrl;
  a.target = "_blank";
  a.rel = "noopener";
  a.innerHTML = `
    <span class="feed-dot" style="background:${item.color}"></span>
    <span class="feed-title">${item.title}</span>
    <span class="feed-time">${timeStr}</span>`;
  return a;
}

function updateFeed(articles) {
  const feed = document.getElementById("live-feed");
  const now = new Date();
  const prevMap = new Map(previousArticles.map((a) => [a.title, a.count]));

  const changed = articles.filter((a) => {
    const prev = prevMap.get(a.title);
    return prev === undefined || prev !== a.count;
  });

  if (changed.length === 0) return;

  feedGeneration++;
  const gen = feedGeneration;

  for (const a of changed) {
    feedQueue.unshift({
      title: a.title,
      count: a.count,
      color: colorScale(a.count),
      time: now,
      gen,
    });
  }

  while (feedQueue.length > 5) {
    feedQueue.pop();
  }

  // Remove excess children from the bottom
  while (feed.children.length > feedQueue.length) {
    feed.removeChild(feed.lastChild);
  }

  // Rebuild: prepend new items, leave existing ones untouched
  const newCount = feedQueue.filter((item) => item.gen === gen).length;
  const existingChildren = Array.from(feed.children);

  // Remove all, re-add in order — but without animation on old items
  feed.innerHTML = "";
  feedQueue.forEach((item, i) => {
    const isNew = item.gen === gen;
    feed.appendChild(makeFeedEl(item, isNew));
  });
}

// ── Data update ──
function updateData(articles) {
  const maxCount = d3.max(articles, (d) => d.count) || 1;
  colorScale.domain([1, Math.max(maxCount, 3)]);

  // Dynamically size bubbles so they all fit on screen
  const n = articles.length || 1;
  const area = width * height;
  const maxRadius = Math.min(
    Math.sqrt(area / n) * 0.42,
    Math.min(width, height) / 4,
    90
  );
  const minRadius = Math.max(14, maxRadius * 0.35);
  radiusScale.domain([1, Math.max(maxCount, 3)]).range([minRadius, maxRadius]);

  legendMinEl.textContent = "1";
  legendMaxEl.textContent = maxCount;
  articleCountEl.textContent = `${articles.length} articles`;


  const existingMap = new Map(nodes.map((n) => [n.title, n]));

  nodes = articles.map((a) => {
    const existing = existingMap.get(a.title);
    return {
      title: a.title,
      count: a.count,
      x: existing ? existing.x : width / 2 + (Math.random() - 0.5) * 200,
      y: existing ? existing.y : height / 2 + (Math.random() - 0.5) * 200,
      vx: existing ? existing.vx : 0,
      vy: existing ? existing.vy : 0,
    };
  });

  simulation.nodes(nodes);
  simulation.force(
    "collide",
    d3.forceCollide((d) => radiusScale(d.count) + 4).strength(0.85)
  );
  simulation.alpha(0.3).restart();

  renderBubbles();
  updateBarChart(articles);
  updateFeed(articles);
  previousArticles = articles.map((a) => ({ ...a }));
}

// ── WebSocket ──
function connect() {
  const ws = new WebSocket(`ws://${window.location.hostname}:8000/ws`);

  ws.onopen = () => {
    statusEl.classList.add("connected");
    statusEl.querySelector(".connection-text").textContent = "LIVE";
  };

  ws.onmessage = (event) => {
    const articles = JSON.parse(event.data);
    updateData(articles);
  };

  ws.onclose = () => {
    statusEl.classList.remove("connected");
    statusEl.querySelector(".connection-text").textContent = "RECONNECTING";
    setTimeout(connect, 3000);
  };

  ws.onerror = () => ws.close();
}

connect();

// ── Resize ──
window.addEventListener("resize", () => {
  const r = bubbleContainer.getBoundingClientRect();
  width = r.width;
  height = r.height;
  svg.attr("width", width).attr("height", height);
  simulation.force("center", d3.forceCenter(width / 2, height / 2));
  simulation.force("x", d3.forceX(width / 2).strength(0.04));
  simulation.force("y", d3.forceY(width / 2).strength(0.04));
  simulation.alpha(0.3).restart();
});
