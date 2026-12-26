/* ─── CONFIG ───────────────────────────────────────────────────── */
const API = "";   // Même origine (FastAPI sert le frontend)

/* ─── STATE ────────────────────────────────────────────────────── */
let currentMode = "image";
let selectedFile = null;
let selectedFileC = null;

/* ─── INIT ─────────────────────────────────────────────────────── */
document.addEventListener("DOMContentLoaded", () => {
  checkHealth();
  initParticles();
  initWeightSlider();
  initNavScroll();
});

/* ─── HEALTH CHECK ─────────────────────────────────────────────── */
async function checkHealth() {
  const dot = document.getElementById("statusDot");
  try {
    const res = await fetch(API + "/api/health", { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    dot.className = "status-dot online";
    dot.title = `✅ Serveur en ligne · ResNet50: ${data.resnet50 ? "✅" : "⚠️ (simulé)"} · BERT: ${data.bert ? "✅" : "⚠️ (simulé)"} · ${data.games_count} jeux`;
  } catch {
    dot.className = "status-dot offline";
    dot.title = "❌ Serveur hors ligne — lancez uvicorn (voir README)";
    showToast("⚠️ Serveur hors ligne. Lancez uvicorn pour activer l'IA réelle.");
  }
}

/* ─── TAB SWITCHING ────────────────────────────────────────────── */
function switchMode(mode) {
  currentMode = mode;
  document.querySelectorAll(".stab").forEach(t => t.classList.remove("active"));
  document.getElementById("tab-" + mode).classList.add("active");
  document.querySelectorAll(".spanel").forEach(p => p.classList.remove("active"));
  document.getElementById("panel-" + mode).classList.add("active");
}

/* ─── FILE HANDLING ────────────────────────────────────────────── */
function onDragOver(e) {
  e.preventDefault();
  document.getElementById("dropZone").classList.add("over");
}
function onDragLeave() {
  document.getElementById("dropZone").classList.remove("over");
}
function onDrop(e) {
  e.preventDefault();
  document.getElementById("dropZone").classList.remove("over");
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith("image/")) loadImagePreview(file, "imgPreview", "imgInfo");
}
function onFileSelect(input) {
  if (input.files[0]) loadImagePreview(input.files[0], "imgPreview", "imgInfo");
}
function onFileSelectC(input) {
  if (input.files[0]) {
    selectedFileC = input.files[0];
    loadImagePreview(input.files[0], "imgPreviewC", null);
  }
}

function loadImagePreview(file, previewId, infoId) {
  if (previewId === "imgPreview") selectedFile = file;

  const reader = new FileReader();
  reader.onload = e => {
    const prev = document.getElementById(previewId);
    prev.src = e.target.result;
    prev.style.display = "block";
  };
  reader.readAsDataURL(file);

  if (infoId) {
    const info = document.getElementById(infoId);
    info.style.display = "block";
    info.textContent = `✅ ${file.name}  ·  ${(file.size / 1024 / 1024).toFixed(2)} MB  ·  Prêt pour l'analyse ResNet50`;
  }

  // Update upload zone
  if (previewId === "imgPreview") {
    document.querySelector("#dropZone .uz-title").textContent = file.name;
    document.querySelector("#dropZone .uz-sub").textContent = "Image chargée — cliquez pour changer";
  }
}

/* ─── CHIP SUGGESTIONS ─────────────────────────────────────────── */
function useChip(el) {
  document.getElementById("textQuery").value = el.textContent;
  document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
  el.classList.add("active");
  document.getElementById("textQuery").focus();
}

/* ─── WEIGHT SLIDER ────────────────────────────────────────────── */
function initWeightSlider() {
  const slider = document.getElementById("weightSlider");
  if (!slider) return;
  slider.addEventListener("input", () => {
    const v = parseInt(slider.value);
    document.getElementById("weightVal").textContent = v + "/" + (100 - v);
  });
}

/* ─── SEARCH ────────────────────────────────────────────────────── */
async function runSearch() {
  const btn = document.getElementById("searchBtn");
  const spinner = document.getElementById("btnSpinner");
  const btnText = document.getElementById("btnText");

  // Validation
  if (currentMode === "image" && !selectedFile) {
    showToast("⚠️ Veuillez uploader une image d'abord.");
    return;
  }
  if (currentMode === "text" && !document.getElementById("textQuery").value.trim()) {
    showToast("⚠️ Veuillez écrire une description.");
    return;
  }

  // UI loading
  btn.disabled = true;
  spinner.style.display = "block";
  document.querySelector(".btn-icon").style.display = "none";
  btnText.textContent = "Analyse en cours...";
  showSkeletons();

  try {
    let data;

    if (currentMode === "image") {
      data = await searchByImage(selectedFile);
    } else if (currentMode === "text") {
      data = await searchByText(document.getElementById("textQuery").value.trim());
    } else {
      data = await searchCombined(
        selectedFileC,
        document.getElementById("textQueryC").value.trim(),
        parseInt(document.getElementById("weightSlider").value)
      );
    }

    displayResults(data);
  } catch (err) {
    console.error(err);
    showToast("❌ Erreur serveur. Vérifiez que uvicorn est lancé.");
    document.getElementById("resultsSection").style.display = "none";
  }

  // Reset UI
  btn.disabled = false;
  spinner.style.display = "none";
  document.querySelector(".btn-icon").style.display = "";
  btnText.textContent = "Rechercher des jeux similaires";
}

async function searchByImage(file) {
  const form = new FormData();
  form.append("file", file);
  form.append("top_k", "6");
  const res = await fetch(API + "/api/search/image", { method: "POST", body: form });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function searchByText(query) {
  const form = new FormData();
  form.append("query", query);
  form.append("top_k", "6");
  const res = await fetch(API + "/api/search/text", { method: "POST", body: form });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function searchCombined(file, query, weightImg) {
  const form = new FormData();
  if (file) form.append("file", file);
  form.append("query", query || "");
  form.append("top_k", "6");
  form.append("weight_image", (weightImg / 100).toFixed(2));
  form.append("weight_text", ((100 - weightImg) / 100).toFixed(2));
  const res = await fetch(API + "/api/search/combined", { method: "POST", body: form });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

/* ─── DISPLAY RESULTS ──────────────────────────────────────────── */
function showSkeletons() {
  const section = document.getElementById("resultsSection");
  const grid = document.getElementById("resultsGrid");
  section.style.display = "block";
  grid.innerHTML = Array(6).fill(`
    <div class="skel">
      <div class="skel-thumb"></div>
      <div class="skel-line"></div>
      <div class="skel-line s"></div>
    </div>`).join("");
  section.scrollIntoView({ behavior: "smooth", block: "start" });
}

function displayResults(data) {
  const meta = document.getElementById("resultsMeta");
  const grid = document.getElementById("resultsGrid");

  const modeLabel = { image: "🖼 Image", text: "📝 Texte", combined: "🔀 Combiné" }[data.mode] || data.mode;
  meta.innerHTML = `
    <div class="rmeta-title">Jeux similaires</div>
    <span class="rmeta-badge">${data.results.length} résultats</span>
    <span class="rmeta-query">${modeLabel} · "${data.query}"</span>
    <span class="rmeta-time">⚡ ${data.elapsed_ms}ms</span>
  `;

  grid.innerHTML = "";
  data.results.forEach((game, i) => {
    const card = document.createElement("div");
    card.className = "game-card";
    card.style.animationDelay = (i * 0.09) + "s";

    const rankClass = i === 0 ? "gc-rank-1" : i === 1 ? "gc-rank-2" : i === 2 ? "gc-rank-3" : "";
    const rankLabel = i === 0 ? "🥇 #1" : i === 1 ? "🥈 #2" : i === 2 ? "🥉 #3" : `#${i + 1}`;
    const sim = Math.min(99.9, game.similarity);

    card.innerHTML = `
      <div class="gc-rank ${rankClass}">${rankLabel}</div>
      <div class="gc-thumb">${game.emoji}</div>
      <div class="gc-body">
        <div class="gc-title" title="${game.title}">${game.title}</div>
        <div class="gc-genre">${game.genre} · ${game.year}</div>
        <div class="gc-bar"><div class="gc-fill" data-target="${sim}"></div></div>
        <div class="gc-score">Similarité: ${sim.toFixed(1)}%</div>
      </div>`;

    card.addEventListener("click", () => openModal(game));
    grid.appendChild(card);

    // Animate similarity bar
    setTimeout(() => {
      const fill = card.querySelector(".gc-fill");
      if (fill) fill.style.width = sim + "%";
    }, 150 + i * 100);
  });
}

/* ─── MODAL ────────────────────────────────────────────────────── */
function openModal(game) {
  const sim = Math.min(99.9, game.similarity || 0);
  const simColor = sim > 80 ? "var(--accent2)" : sim > 60 ? "var(--gold)" : "var(--accent3)";

  document.getElementById("modalContent").innerHTML = `
    <div style="text-align:center; margin-bottom:1.5rem;">
      <div style="font-size:4rem; margin-bottom:0.6rem; line-height:1;">${game.emoji}</div>
      <h2 style="font-size:1.3rem; font-weight:800; color:var(--white); margin-bottom:4px;">${game.title}</h2>
      <div style="font-size:0.8rem; color:var(--muted); font-family:var(--mono);">${game.genre} · ${game.year} · ${game.developer}</div>
    </div>

    <div style="background:var(--bg2); border-radius:var(--r); padding:1rem; margin-bottom:1rem;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span style="font-size:0.78rem; color:var(--muted);">Score de Similarité IA</span>
        <span style="font-size:1.2rem; font-weight:700; color:${simColor}; font-family:var(--mono);">${sim.toFixed(1)}%</span>
      </div>
      <div style="height:5px; background:var(--bg3); border-radius:3px; overflow:hidden;">
        <div style="height:100%; width:${sim}%; background:linear-gradient(90deg,var(--accent),var(--accent2)); border-radius:3px; transition:width 0.8s;"></div>
      </div>
    </div>

    <div style="background:var(--bg2); border-radius:var(--r); padding:1rem; margin-bottom:1rem;">
      <div style="font-size:0.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:0.1em; margin-bottom:0.5rem;">Description</div>
      <p style="font-size:0.85rem; color:var(--muted2); line-height:1.65;">${game.description}</p>
    </div>

    <div style="display:flex; align-items:center; gap:1rem; font-size:0.78rem; color:var(--muted); margin-bottom:0.8rem;">
      <span>⭐ <strong style="color:var(--text)">${game.rating}/10</strong></span>
      <span>📅 <strong style="color:var(--text)">${game.year}</strong></span>
      <span>🏢 <strong style="color:var(--text)">${game.developer}</strong></span>
    </div>

    <div class="modal-tags">
      ${game.tags.map(t => `<span class="modal-tag">${t}</span>`).join("")}
    </div>

    <div style="margin-top:1rem; padding:0.8rem; background:rgba(108,99,255,0.08); border:1px solid rgba(108,99,255,0.2); border-radius:var(--r); font-size:0.75rem; color:var(--muted2); font-family:var(--mono);">
      🧠 Vecteur analysé par ${currentMode === "image" ? "ResNet50 (2048D)" : currentMode === "text" ? "BERT/all-MiniLM (384D)" : "ResNet50 + BERT (fusionné)"}
    </div>
  `;

  document.getElementById("modalBg").classList.add("open");
}

function closeModal() {
  document.getElementById("modalBg").classList.remove("open");
}

document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

/* ─── PARTICLES ─────────────────────────────────────────────────── */
function initParticles() {
  const container = document.getElementById("particles");
  if (!container) return;
  const count = 25;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement("div");
    const size = Math.random() * 3 + 1;
    const x = Math.random() * 100;
    const y = Math.random() * 100;
    const dur = Math.random() * 15 + 8;
    const delay = Math.random() * 10;
    dot.style.cssText = `
      position: absolute;
      left: ${x}%; top: ${y}%;
      width: ${size}px; height: ${size}px;
      border-radius: 50%;
      background: ${Math.random() > 0.5 ? "rgba(108,99,255,0.5)" : "rgba(0,212,170,0.4)"};
      animation: floatParticle ${dur}s ${delay}s ease-in-out infinite alternate;
      pointer-events: none;
    `;
    container.appendChild(dot);
  }

  const style = document.createElement("style");
  style.textContent = `
    @keyframes floatParticle {
      0%  { transform: translate(0, 0) scale(1); opacity: 0.4; }
      100%{ transform: translate(${Math.random() > 0.5 ? "" : "-"}${20+Math.random()*30}px, ${Math.random() > 0.5 ? "" : "-"}${20+Math.random()*30}px) scale(${0.5+Math.random()}); opacity: 0.9; }
    }
  `;
  document.head.appendChild(style);
}

/* ─── NAV SCROLL ───────────────────────────────────────────────── */
function initNavScroll() {
  const nav = document.getElementById("navbar");
  window.addEventListener("scroll", () => {
    nav.style.background = window.scrollY > 50
      ? "rgba(4,8,18,0.95)"
      : "rgba(4,8,18,0.8)";
  });

  // Active nav link on scroll
  const sections = ["search", "pipeline", "tech"];
  window.addEventListener("scroll", () => {
    let current = "";
    sections.forEach(id => {
      const el = document.getElementById(id);
      if (el && window.scrollY >= el.offsetTop - 100) current = id;
    });
    document.querySelectorAll(".nav-link").forEach(link => {
      link.classList.toggle("active", link.getAttribute("href") === "#" + current);
    });
  });
}

function smoothScroll(selector) {
  const el = document.querySelector(selector);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ─── TOAST ────────────────────────────────────────────────────── */
let toastTimeout;
function showToast(msg) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 3500);
}
