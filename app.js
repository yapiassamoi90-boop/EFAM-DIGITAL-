/* =========================================================
   1. CONFIGURATION FIREBASE REALTIME DATABASE
   ========================================================= */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBfNlIBwh1mCYZYzV05UjWOg349VSeNtqc",
  authDomain: "gestion-ad-eglise.firebaseapp.com",
  databaseURL: "https://gestion-ad-eglise-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "gestion-ad-eglise",
  storageBucket: "gestion-ad-eglise.firebasestorage.app",
  messagingSenderId: "565084347172",
  appId: "1:565084347172:web:0985d79f27f59870a0f1b1"
};

const DRIVE_UPLOAD_URL = "https://drive.google.com/drive/my-drive";
const CATEGORIES_EFAM = ["U10", "U12", "U14", "U15", "U17", "U19"];
const SCAN_KEYS = [
  { key: "photo", label: "Photo de l'enfant", input: "scanPhoto" },
  { key: "extraitNaissance", label: "Extrait < 6 mois", input: "scanExtrait" },
  { key: "bulletin", label: "Bulletin scolaire", input: "scanBulletin" },
  { key: "bilanSante", label: "Bilan de santé", input: "scanSante" },
  { key: "pieceScolaire", label: "Pièce scolaire", input: "scanScolaire" },
  { key: "pieceIdentiteParent", label: "Pièce ID parent", input: "scanParentId" }
];

let fbDb = null;
const isFirebaseConfigured =
  window.firebase &&
  FIREBASE_CONFIG.databaseURL &&
  FIREBASE_CONFIG.databaseURL.startsWith("https://");

if (isFirebaseConfigured) {
  const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(FIREBASE_CONFIG);
  fbDb = firebase.database(app);
}

/* =========================================================
   2. CODES PAR DÉFAUT & FONDATEURS
   ========================================================= */
const DEFAULT_SECURITY = {
  bureauMaster: "EFAM2026",
  president: "PRES2026",
  vp: "VP2026",
  sg: "SG2026",
  tresorier: "TRES2026",
  partenaire: "PART2026"
};

const POSTE_LABELS = {
  president: "Président",
  vp: "Vice-Président",
  sg: "Secrétaire Général",
  tresorier: "Trésorier",
  partenaire: "Partenaire / Sponsor"
};

const FONDATEURS = [
  "AKAFFOU Kouadio Franck Alex",
  "TONAN Herve Bebel",
  "ASSA née TRAH Nathalie Angele",
  "ASSAMOI Yapi Hyppolite",
  "TCHAMAN Reine Marlyse",
  "ATCHOWO Alloh Yannick Guy Roland",
  "DOUAYERE Jean-Charles",
  "TRAORE Moussa",
  "PANGNI Comoe Regis",
  "N'DRI Blaise Juvenal Kouadio",
  "KOUASSI Kouakou Franck",
  "DIOMANDE YAYA"
];

const DEFAULT_FONDATEUR_PIN = "1234";

/* =========================================================
   3. ÉTAT & BASE DE DONNÉES
   ========================================================= */
let currentUser = null;
let unlockedPostes = new Set();
let activeTab = "president";
let loginRole = "bureau";
let meetingFilter = "Parents";
let docCategoryFilter = "ALL";
let matchResultFilter = "ALL";
let editingJoueurCode = null;
let editingSponsorIdx = null;

const DEFAULT_DB = {
  security: { ...DEFAULT_SECURITY },
  fondateurPins: {},
  joueurs: [],
  blessures: [],
  transferts: [],
  scolaire: [],
  matchs: [],
  performances: [],
  cotisations: [],
  tresorerieMouvements: [],
  decaissements: [],
  sponsors: [],
  dons: [],
  reunions: [],
  objectifs: [],
  documents: [],
  contributions: []
};

let db = JSON.parse(localStorage.getItem("efam_db_v3")) || DEFAULT_DB;
db.security = { ...DEFAULT_SECURITY, ...(db.security || {}) };
if (!db.fondateurPins) db.fondateurPins = {};
if (!db.tresorerieMouvements) db.tresorerieMouvements = [];
if (!db.decaissements) db.decaissements = [];

function getCode(key) {
  return (db.security && db.security[key]) || DEFAULT_SECURITY[key];
}

function getFondateurPin(name) {
  return (db.fondateurPins && db.fondateurPins[name]) || DEFAULT_FONDATEUR_PIN;
}

function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function categoryOptionsHtml(selected = "U10") {
  return CATEGORIES_EFAM
    .map((cat) => `<option value="${cat}" ${cat === selected ? "selected" : ""}>${cat}</option>`)
    .join("");
}

function isExtraitMoinsDe6Mois(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  const limite = new Date();
  limite.setMonth(limite.getMonth() - 6);
  return d >= limite;
}

function isDirectPiece(val) {
  return typeof val === "string" && (val.startsWith("data:image/") || val.startsWith("data:application/pdf"));
}

function compressImageFile(file, maxWidth = 850, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round((img.width || maxWidth) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxWidth) * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = String(reader.result || "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

window.handlePieceFileChange = async function (inputEl, hiddenName, labelText) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;

  if (file.type === "application/pdf" && file.size > 900 * 1024) {
    window.alert("PDF trop lourd (> 900 Ko) pour un aperçu direct. Préférez un scan image ou un lien Drive.");
    inputEl.value = "";
    return;
  }

  try {
    const dataUrl = await compressImageFile(file, 850, 0.72);
    if (dataUrl.length > 1400000) {
      window.alert("Fichier encore trop volumineux après compression. Choisissez un fichier plus léger ou un lien Drive.");
      inputEl.value = "";
      return;
    }
    const form = inputEl.closest("form");
    const hidden = form ? form.querySelector(`input[name="${hiddenName}"]`) : null;
    if (hidden) {
      hidden.value = dataUrl;
      hidden.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const status = form ? form.querySelector(`[data-piece-status="${hiddenName}"]`) : null;
    if (status) {
      status.textContent = `✓ ${labelText} prêt (${Math.round(dataUrl.length / 1024)} Ko)`;
      status.style.color = "#15803d";
    }
  } catch (err) {
    window.alert("Impossible de lire ce fichier.");
  }
};

window.previewPieceDirect = function (titre, source) {
  if (!source) return;
  const existing = document.getElementById("piecePreviewModal");
  if (existing) existing.remove();

  const isPdf = source.startsWith("data:application/pdf") || /\.pdf($|\?)/i.test(source);
  const isHttp = /^https?:\/\//i.test(source);
  const bodyHtml = isPdf
    ? `<iframe src="${escapeHtml(source)}" style="width:100%;height:70vh;border:0;border-radius:8px;"></iframe>`
    : isHttp && !/\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(source)
      ? `<p style="margin:12px 0;">Lien externe : <a href="${escapeHtml(source)}" target="_blank" rel="noopener">${escapeHtml(source)}</a></p>`
      : `<img src="${escapeHtml(source)}" alt="${escapeHtml(titre)}" style="max-width:100%;max-height:70vh;display:block;margin:0 auto;border-radius:8px;" />`;

  const modal = document.createElement("div");
  modal.id = "piecePreviewModal";
  modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.65);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;";
  modal.innerHTML = `
    <div style="background:#fff;color:#111;max-width:820px;width:100%;border-radius:12px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;">
        <h4 style="margin:0;">${escapeHtml(titre)}</h4>
        <button type="button" class="btn-sm" onclick="document.getElementById('piecePreviewModal').remove()">Fermer</button>
      </div>
      ${bodyHtml}
    </div>`;
  modal.addEventListener("click", (ev) => {
    if (ev.target === modal) modal.remove();
  });
  document.body.appendChild(modal);
};

window.openJoueurPiecePreview = function (code, scanKey, labelText) {
  const j = (db.joueurs || []).find((x) => x.code === code);
  const src = j && j.scans ? j.scans[scanKey] : "";
  if (!src) return;
  if (/^https?:\/\//i.test(src) && !/\.(jpg|jpeg|png|webp|gif|pdf)($|\?)/i.test(src)) {
    window.open(src, "_blank", "noopener,noreferrer");
    return;
  }
  window.previewPieceDirect(`${code} — ${labelText}`, src);
};

window.togglePwd = function (inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPwd = input.type === "password";
  input.type = isPwd ? "text" : "password";
  if (btn) btn.textContent = isPwd ? "🙈" : "👁";
};

function setSyncText(text) {
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = text;
}

function populatePartenaireSuggestions() {
  const input = document.getElementById("partenaireName");
  if (!input) return;

  const names = new Set();
  (db.sponsors || []).forEach((s) => s && s.nom && names.add(String(s.nom).trim()));

  let listEl = document.getElementById("partenaireSuggestions");
  if (!listEl && names.size) {
    listEl = document.createElement("select");
    listEl.id = "partenaireSuggestions";
    listEl.style.cssText = "margin-top:6px;width:100%;padding:8px;border-radius:8px;border:1px solid #d1d5db;font-size:0.88rem;";
    listEl.addEventListener("change", () => {
      if (listEl.value) input.value = listEl.value;
    });
    input.insertAdjacentElement("afterend", listEl);
  }

  if (!listEl) return;
  if (!names.size) {
    listEl.remove();
    return;
  }

  const currentVal = input.value;
  listEl.innerHTML =
    `<option value="">— Choisir un sponsor / partenaire enregistré (optionnel) —</option>` +
    Array.from(names)
      .sort((a, b) => a.localeCompare(b, "fr"))
      .map((n) => `<option value="${escapeHtml(n)}" ${n === currentVal ? "selected" : ""}>${escapeHtml(n)}</option>`)
      .join("");
}

function setupFondateurLoginUI() {
  const container = document.getElementById("fondateurLoginFields");
  if (!container || document.getElementById("fondateurPin")) return;

  const existingInput = document.getElementById("fondateurName");
  const select = document.createElement("select");
  select.id = "fondateurName";
  select.required = true;
  select.style.cssText = "width:100%;padding:10px;border-radius:8px;border:1px solid #d1d5db;margin-bottom:10px;";
  select.innerHTML =
    `<option value="">— Sélectionnez votre nom de fondateur —</option>` +
    FONDATEURS.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("");

  if (existingInput) {
    existingInput.replaceWith(select);
  } else {
    container.prepend(select);
  }

  const pinGroup = document.createElement("div");
  pinGroup.className = "form-group";
  pinGroup.innerHTML = `
    <label for="fondateurPin">Code PIN personnel (4 à 6 chiffres)</label>
    ${passwordFieldHtml("fondateurPin", "Ex: 1234", 'inputmode="numeric" maxlength="6"')}
    <small style="color:#6b7280;display:block;margin-top:4px;">PIN par défaut à la 1re connexion : <strong>${DEFAULT_FONDATEUR_PIN}</strong> (modifiable dans <em>Mes cotisations</em>).</small>
  `;
  container.appendChild(pinGroup);
}

function saveDB() {
  localStorage.setItem("efam_db_v3", JSON.stringify(db));
  populatePartenaireSuggestions();
  if (!fbDb) {
    setSyncText("● Mode local actif (Firebase non configuré)");
    return;
  }
  fbDb
    .ref("efam_store/main")
    .set({ payload: db, updatedAt: Date.now() })
    .then(() => setSyncText("● Synchronisé Firebase (temps réel)"))
    .catch(() => setSyncText("⚠ Hors-ligne (sauvegardé en local)"));
}

function syncFromCloud() {
  setupFondateurLoginUI();
  populatePartenaireSuggestions();
  if (!fbDb) return;
  const modeEl = document.getElementById("syncModeLabel");
  if (modeEl) modeEl.textContent = "Firebase connecté";

  fbDb.ref("efam_store/main").on(
    "value",
    (snap) => {
      const val = snap.val();
      if (val && val.payload) {
        db = { ...DEFAULT_DB, ...val.payload };
        db.security = { ...DEFAULT_SECURITY, ...(db.security || {}) };
        if (!db.fondateurPins) db.fondateurPins = {};
        if (!db.tresorerieMouvements) db.tresorerieMouvements = [];
        if (!db.decaissements) db.decaissements = [];
        localStorage.setItem("efam_db_v3", JSON.stringify(db));
        setupFondateurLoginUI();
        populatePartenaireSuggestions();
        setSyncText("● Synchronisé Firebase (temps réel)");
        if (currentUser) renderView();
      } else {
        saveDB();
      }
    },
    () => setSyncText("⚠ Erreur lecture Firebase (mode local)")
  );
}

document.getElementById("forceSyncBtn").addEventListener("click", () => {
  if (!fbDb) {
    setSyncText("● Renseignez FIREBASE_CONFIG dans app.js");
    return;
  }
  fbDb
    .ref("efam_store/main")
    .once("value")
    .then((snap) => {
      const val = snap.val();
      if (val && val.payload) {
        db = { ...DEFAULT_DB, ...val.payload };
        db.security = { ...DEFAULT_SECURITY, ...(db.security || {}) };
        if (!db.fondateurPins) db.fondateurPins = {};
        if (!db.tresorerieMouvements) db.tresorerieMouvements = [];
        if (!db.decaissements) db.decaissements = [];
        localStorage.setItem("efam_db_v3", JSON.stringify(db));
        setupFondateurLoginUI();
        populatePartenaireSuggestions();
        setSyncText("● Synchronisé Firebase (manuel)");
        if (currentUser) renderView();
      }
    })
    .catch(() => setSyncText("⚠ Impossible de joindre Firebase"));
});

/* =========================================================
   4. CONNEXION
   ========================================================= */
document.querySelectorAll(".role-tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".role-tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loginRole = btn.dataset.role;
    document.getElementById("bureauLoginFields").classList.toggle("hidden", loginRole !== "bureau");
    document.getElementById("fondateurLoginFields").classList.toggle("hidden", loginRole !== "fondateur");
    document.getElementById("staffLoginFields").classList.toggle("hidden", loginRole !== "staff");
    const pFields = document.getElementById("partenaireLoginFields");
    if (pFields) pFields.classList.toggle("hidden", loginRole !== "partenaire");
    if (loginRole === "fondateur") setupFondateurLoginUI();
    if (loginRole === "partenaire") populatePartenaireSuggestions();
    document.getElementById("loginError").textContent = "";
  });
});

document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const err = document.getElementById("loginError");
  err.textContent = "";
  unlockedPostes = new Set();

  if (loginRole === "bureau") {
    const master = document.getElementById("bureauMasterCode").value.trim();
    if (master !== getCode("bureauMaster")) {
      err.textContent = "Code d'accès général du Bureau incorrect.";
      return;
    }
    currentUser = { role: "bureau", name: "Bureau EFAM" };
  } else if (loginRole === "fondateur") {
    setupFondateurLoginUI();
    const name = document.getElementById("fondateurName").value.trim();
    const pinEl = document.getElementById("fondateurPin");
    const pin = pinEl ? pinEl.value.trim() : "";
    if (!name || !FONDATEURS.includes(name)) {
      err.textContent = "Veuillez sélectionner votre nom dans la liste des fondateurs.";
      return;
    }
    if (!pin) {
      err.textContent = "Veuillez saisir votre code PIN personnel.";
      return;
    }
    if (pin !== getFondateurPin(name)) {
      err.textContent = "Code PIN incorrect pour ce fondateur.";
      return;
    }
    currentUser = { role: "fondateur", name };
    if (pinEl) pinEl.value = "";
  } else if (loginRole === "partenaire") {
    const nameEl = document.getElementById("partenaireName");
    const codeEl = document.getElementById("partenaireCode");
    const name = nameEl ? nameEl.value.trim() : "";
    const code = codeEl ? codeEl.value.trim() : "";
    if (!name) {
      err.textContent = "Veuillez entrer le nom de votre structure / sponsor.";
      return;
    }
    if (code !== getCode("partenaire")) {
      err.textContent = "Code Partenaire / Sponsor incorrect.";
      return;
    }
    currentUser = { role: "partenaire", name };
  } else {
    const name = document.getElementById("staffName").value.trim() || "Coach / Staff";
    currentUser = { role: "staff", name };
  }

  editingJoueurCode = null;
  editingSponsorIdx = null;
  matchResultFilter = "ALL";
  docCategoryFilter = "ALL";
  activeTab = getTabs()[0].id;
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  document.getElementById("userDisplayName").textContent = currentUser.name;
  document.getElementById("userRoleBadge").textContent = currentUser.role.toUpperCase();
  renderNav();
  renderView();
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  currentUser = null;
  editingJoueurCode = null;
  editingSponsorIdx = null;
  unlockedPostes.clear();
  document.getElementById("bureauMasterCode").value = "";
  const pinEl = document.getElementById("fondateurPin");
  if (pinEl) pinEl.value = "";
  document.getElementById("appShell").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
});

function getTabs() {
  if (currentUser.role === "bureau") {
    const pending = (db.contributions || []).filter((c) => c.statut === "En attente").length;
    return [
      { id: "president", label: "Président" },
      { id: "vp", label: "VP (Sport & Santé)" },
      { id: "sg", label: `SG${pending ? ` · ${pending}` : ""}` },
      { id: "tresorier", label: "Trésorier" },
      { id: "joueurs", label: "Joueurs & Scans" },
      { id: "matchs", label: "Matchs & Perf." },
      { id: "reunions", label: "Réunions & Docs" },
      { id: "securite", label: "Codes" }
    ];
  }
  if (currentUser.role === "fondateur") {
    return [
      { id: "apercu_fondateur", label: "Vue d'ensemble" },
      { id: "effectifs", label: "Effectifs & Santé" },
      { id: "matchs", label: "Matchs (V/N/D) & Perf." },
      { id: "scolaire_obj", label: "Scolaire & Objectifs" },
      { id: "cotisations", label: "Mes cotisations" },
      { id: "contribuer", label: "Donner une info" }
    ];
  }
  if (currentUser.role === "partenaire") {
    return [
      { id: "espace_partenaire", label: "Mon partenariat" },
      { id: "docs_publics", label: "Photos & Médias" },
      { id: "msg_partenaire", label: "Contacter le Bureau" }
    ];
  }
  return [
    { id: "joueurs", label: "Saisie Joueurs / Scans" },
    { id: "matchs", label: "Saisie Matchs / Perf." }
  ];
}

function renderNav() {
  const nav = document.getElementById("mainNav");
  nav.innerHTML = getTabs()
    .map((t) => `<button class="nav-btn ${t.id === activeTab ? "active" : ""}" onclick="switchTab('${t.id}')">${t.label}</button>`)
    .join("");
}

window.switchTab = function (id) {
  activeTab = id;
  editingJoueurCode = null;
  editingSponsorIdx = null;
  renderNav();
  renderView();
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function matchBadgeClass(resultat) {
  if (resultat === "V") return "badge-green";
  if (resultat === "D") return "badge-red";
  return "badge-gold";
}

function passwordFieldHtml(id, placeholder, extraAttrs = "") {
  return `
    <div class="password-wrap">
      <input type="password" id="${id}" placeholder="${placeholder}" ${extraAttrs} />
      <button type="button" class="toggle-eye" onclick="togglePwd('${id}', this)" title="Afficher / masquer">👁</button>
    </div>`;
}

function driveScanFieldHtml(inputName, placeholder, value = "", labelText = "") {
  const safeVal = escapeHtml(value || "");
  const safePh = escapeHtml(placeholder);
  const safeLabel = escapeHtml(labelText || placeholder);
  return `
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
      <input name="${escapeHtml(inputName)}" value="${safeVal}" placeholder="${safePh}" style="flex:1;min-width:190px;" />
      <button class="btn-sm" type="button" onclick="openUploadDrive('${escapeHtml(inputName)}', '${safeLabel}')">Upload Drive</button>
    </div>`;
}

function directPieceFieldHtml(inputName, labelText, value = "") {
  const safeVal = escapeHtml(value || "");
  const hasDirect = isDirectPiece(value);
  return `
    <div style="border:1px solid #e5e7eb;border-radius:8px;padding:8px;background:#fff;min-width:240px;flex:1;">
      <div style="font-size:0.82rem;font-weight:600;margin-bottom:4px;">${escapeHtml(labelText)}</div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        <input type="file" accept="image/*,application/pdf" onchange="handlePieceFileChange(this, '${escapeHtml(inputName)}', '${escapeHtml(labelText)}')" style="font-size:0.78rem;max-width:185px;" />
        <input type="hidden" name="${escapeHtml(inputName)}" value="${safeVal}" />
        <button class="btn-sm" type="button" onclick="openUploadDrive('${escapeHtml(inputName)}', '${escapeHtml(labelText)}')">Lien Drive</button>
      </div>
      <div data-piece-status="${escapeHtml(inputName)}" style="font-size:0.76rem;margin-top:4px;color:${hasDirect ? "#15803d" : value ? "#2563eb" : "#6b7280"};">
        ${hasDirect ? "✓ Pièce chargée (aperçu direct)" : value ? "Lien Drive enregistré" : "Aucune pièce"}
      </div>
    </div>`;
}

window.openUploadDrive = function (inputName, labelText) {
  try {
    window.open(DRIVE_UPLOAD_URL, "_blank", "noopener,noreferrer");
  } catch (err) {
    // Ignore si le navigateur bloque l'ouverture automatique
  }
  const pasted = window.prompt(
    `1) Déposez le fichier ou sous-dossier (${labelText || "document"}) dans Google Drive.\n` +
    `2) Partagez-le avec les comptes autorisés du Bureau (ou Lecteur si média public).\n` +
    `3) Collez le lien https:// ici :`
  );
  if (typeof pasted !== "string") return;
  const clean = pasted.trim();
  if (!clean) return;
  if (!/^https?:\/\//i.test(clean)) {
    window.alert("Lien ignoré : collez une adresse qui commence par https://");
    return;
  }
  const inputs = Array.from(document.querySelectorAll(`form input[name="${inputName}"]`));
  const targetInput = inputs.reverse().find((el) => el.closest("form")?.offsetParent !== null) || inputs[0];
  if (targetInput) {
    targetInput.value = clean;
    targetInput.dispatchEvent(new Event("change", { bubbles: true }));
    const status = targetInput.closest("form")?.querySelector(`[data-piece-status="${inputName}"]`);
    if (status) {
      status.textContent = "Lien Drive enregistré";
      status.style.color = "#2563eb";
    }
  }
};

function requirePoste(posteKey, renderFn) {
  if (unlockedPostes.has(posteKey)) return renderFn();
  const label = POSTE_LABELS[posteKey];
  return `
    <div class="lock-box">
      <h4>Dossier protégé : ${label}</h4>
      <p>Entrez le code d'accès propre au ${label} pour ouvrir ce dossier.</p>
      <div class="form-group">
        ${passwordFieldHtml(`unlock_${posteKey}`, `Code ${label}`)}
      </div>
      <button class="btn-primary" type="button" onclick="unlockPoste('${posteKey}')">Déverrouiller ${label}</button>
      <div id="unlockErr_${posteKey}" class="error-msg"></div>
    </div>`;
}

window.unlockPoste = function (posteKey) {
  const code = document.getElementById(`unlock_${posteKey}`).value.trim();
  const err = document.getElementById(`unlockErr_${posteKey}`);
  if (code !== getCode(posteKey)) {
    err.textContent = `Code ${POSTE_LABELS[posteKey]} incorrect.`;
    return;
  }
  unlockedPostes.add(posteKey);
  renderView();
};

function renderLinkOrDash(url, label = "Ouvrir") {
  if (!url) return `<span class="badge badge-red">Manquant</span>`;
  return url.startsWith("http")
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`
    : escapeHtml(url);
}

function renderView() {
  const box = document.getElementById("viewContainer");

  /* ===== PRÉSIDENT ===== */
  if (activeTab === "president") {
    box.innerHTML = requirePoste("president", () => {
      const total = db.joueurs.length;
      const blessesTotal = db.blessures.filter((b) => b.statut !== "Apte").length;
      const blessesBloques = db.blessures.filter((b) => !b.autorise).length;
      const presLow = db.joueurs.filter((j) => j.presence < 70);
      const scolLow = db.joueurs.filter((j) => j.moyenne < 10);
      const docsKo = db.joueurs.filter((j) => !j.docsOk);
      const extraitKo = db.joueurs.filter((j) => j.extraitOk === false);
      const pendingSg = (db.contributions || []).filter((c) => c.statut === "En attente").length;
      const pendingDec = (db.decaissements || []).filter((d) => d.statut === "En attente").length;

      const cotisPromis = db.cotisations.reduce((s, c) => s + Number(c.promis), 0);
      const cotisVerse = db.cotisations.reduce((s, c) => s + Number(c.verse), 0);
      const resteCotis = Math.max(0, cotisPromis - cotisVerse);
      const donsTotal = db.dons.reduce((s, d) => s + Number(d.valeur), 0);
      const moyGen = total ? (db.joueurs.reduce((s, j) => s + Number(j.moyenne), 0) / total).toFixed(1) : "0.0";

      const v = db.matchs.filter((m) => m.resultat === "V").length;
      const n = db.matchs.filter((m) => m.resultat === "N").length;
      const d = db.matchs.filter((m) => m.resultat === "D").length;

      return `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Effectif actif</div><div class="kpi-value">${total}</div></div>
          <div class="kpi-card danger"><div class="kpi-label">Blessés / Bloqués</div><div class="kpi-value">${blessesTotal} (${blessesBloques})</div></div>
          <div class="kpi-card gold"><div class="kpi-label">Moyenne scolaire</div><div class="kpi-value">${moyGen}/20</div></div>
          <div class="kpi-card green"><div class="kpi-label">Encaissé (Cotis. + Dons)</div><div class="kpi-value">${(cotisVerse + donsTotal).toLocaleString()} F</div></div>
          <div class="kpi-card danger"><div class="kpi-label">Reste à recouvrer</div><div class="kpi-value">${resteCotis.toLocaleString()} F</div></div>
          <div class="kpi-card"><div class="kpi-label">Bilan matchs (V-N-D)</div><div class="kpi-value">${v} - ${n} - ${d}</div></div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Pilotage rapide des pôles</h3></div>
          <div class="sub-tabs" style="flex-wrap:wrap;gap:8px;">
            <button class="nav-btn" type="button" onclick="switchTab('sg')">SG · ${pendingSg} validation(s)</button>
            <button class="nav-btn" type="button" onclick="switchTab('vp')">VP · ${blessesBloques} bloqué(s)</button>
            <button class="nav-btn" type="button" onclick="switchTab('tresorier')">Trésorier · ${pendingDec} décaissement(s)</button>
            <button class="nav-btn" type="button" onclick="switchTab('matchs')">Matchs & Perf.</button>
            <button class="nav-btn" type="button" onclick="switchTab('reunions')">Réunions & Docs</button>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Alertes automatiques du Président</h3></div>
          <ul class="alert-list">
            ${pendingSg ? `<li>SG : ${pendingSg} info(s) en attente de validation</li>` : ""}
            ${pendingDec ? `<li>Trésorerie : ${pendingDec} demande(s) de décaissement en attente</li>` : ""}
            ${blessesBloques ? `<li>VP Santé : ${blessesBloques} joueur(s) sans autorisation médicale de reprise</li>` : ""}
            ${presLow.map((j) => `<li>Présence &lt; 70% : ${escapeHtml(j.code)} ${escapeHtml(j.nom)} (${j.presence}%)</li>`).join("")}
            ${scolLow.map((j) => `<li>Scolaire &lt; 10/20 : ${escapeHtml(j.code)} ${escapeHtml(j.nom)} (${j.moyenne})</li>`).join("")}
            ${extraitKo.map((j) => `<li>Extrait de naissance &gt; 6 mois ou manquant : ${escapeHtml(j.code)} ${escapeHtml(j.nom)}</li>`).join("")}
            ${docsKo.map((j) => `<li>Dossier scans incomplet : ${escapeHtml(j.code)} ${escapeHtml(j.nom)}</li>`).join("")}
            ${!pendingSg && !pendingDec && !blessesBloques && !presLow.length && !scolLow.length && !extraitKo.length && !docsKo.length ? '<li class="ok">Aucune alerte critique. Tout est au vert.</li>' : ""}
          </ul>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Objectifs de l'année</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Domaine</th><th>Objectif</th><th>Resp.</th><th>Échéance</th><th>Avancement</th><th>Action</th></tr></thead>
            <tbody>
              ${db.objectifs.map((o, idx) => `
                <tr>
                  <td>${escapeHtml(o.domaine)}</td><td>${escapeHtml(o.titre)}</td><td>${escapeHtml(o.responsable)}</td>
                  <td>${escapeHtml(o.echeance)}</td><td><strong>${o.avancement}%</strong></td>
                  <td><button class="btn-sm btn-ok" type="button" onclick="bumpObjectif(${idx})">+10%</button></td>
                </tr>`).join("")}
            </tbody>
          </table></div>
        </div>`;
    });
    return;
  }

  /* ===== VP ===== */
  if (activeTab === "vp") {
    box.innerHTML = requirePoste("vp", () => `
      <div class="panel">
        <div class="panel-header"><h3>Blessures & Santé (Autorisation médicale bloquante)</h3></div>
        <form class="inline-form" onsubmit="addBlessure(event)">
          <input name="joueur" placeholder="Code & Nom joueur" required />
          <input name="type" placeholder="Type blessure" required />
          <input name="lieu" placeholder="Lieu de soins" required />
          <input name="cout" type="number" placeholder="Coût (FCFA)" required />
          <input name="retour" type="date" required />
          <select name="autorise"><option value="false">Autorisation médecin : NON</option><option value="true">Autorisation médecin : OUI</option></select>
          <button class="btn-primary" type="submit">+ Déclarer</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>Joueur</th><th>Blessure</th><th>Lieu</th><th>Coût</th><th>Retour</th><th>Reprise</th></tr></thead>
        <tbody>${db.blessures.map((b) => `<tr><td>${escapeHtml(b.joueur)}</td><td>${escapeHtml(b.type)}</td><td>${escapeHtml(b.lieu)}</td><td>${Number(b.cout).toLocaleString()} F</td><td>${escapeHtml(b.retour)}</td><td><span class="badge ${b.autorise ? "badge-green" : "badge-red"}">${b.autorise ? "APTE" : "BLOQUÉ"}</span></td></tr>`).join("")}</tbody></table></div>
      </div>`);
    return;
  }

  /* ===== SG ===== */
  if (activeTab === "sg") {
    box.innerHTML = requirePoste("sg", () => `
      <div class="panel">
        <div class="panel-header"><h3>Validations des infos envoyées (Fondateurs & Partenaires)</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Auteur</th><th>Type</th><th>Message</th><th>Statut</th><th>Action</th></tr></thead>
        <tbody>
          ${db.contributions.length ? db.contributions.map((c, idx) => `
            <tr>
              <td>${escapeHtml(c.auteur)}</td><td>${escapeHtml(c.type)}</td><td>${escapeHtml(c.message)}</td>
              <td><span class="badge ${c.statut === "Validé" ? "badge-green" : c.statut === "Rejeté" ? "badge-red" : "badge-gold"}">${escapeHtml(c.statut)}</span></td>
              <td>
                <button class="btn-sm btn-ok" onclick="decideContrib(${idx}, 'Validé')">Valider</button>
                <button class="btn-sm btn-no" onclick="decideContrib(${idx}, 'Rejeté')">Rejeter</button>
              </td>
            </tr>`).join("") : '<tr><td colspan="5">Aucune contribution en attente.</td></tr>'}
        </tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Suivi scolaire (alerte &lt; 10/20)</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Trimestre</th><th>Joueur</th><th>École / Classe</th><th>Moyenne</th><th>Tendance</th></tr></thead>
        <tbody>${db.scolaire.map((s) => `<tr><td>${escapeHtml(s.trimestre)}</td><td>${escapeHtml(s.joueur)}</td><td>${escapeHtml(s.ecole)} (${escapeHtml(s.classe)})</td><td><span class="badge ${s.moyenne < 10 ? "badge-red" : "badge-green"}">${s.moyenne}/20</span></td><td>${escapeHtml(s.tendance)}</td></tr>`).join("")}</tbody></table></div>
      </div>`);
    return;
  }

  /* ===== TRÉSORIER ===== */
  if (activeTab === "tresorier") {
    box.innerHTML = requirePoste("tresorier", () => {
      const mvt = db.tresorerieMouvements || [];
      const dec = db.decaissements || [];
      const sponsors = db.sponsors || [];
      const dons = db.dons || [];
      const cotis = db.cotisations || [];

      const totalEntrees = mvt.filter((x) => x.type === "Entrée").reduce((s, x) => s + Number(x.montant || 0), 0);
      const totalSorties = mvt.filter((x) => x.type === "Sortie").reduce((s, x) => s + Number(x.montant || 0), 0);
      const solde = totalEntrees - totalSorties;

      const totalSponsors = sponsors.reduce((s, x) => s + Number(x.montant || 0), 0);
      const totalDons = dons.reduce((s, x) => s + Number(x.valeur || 0), 0);
      const totalCotisVerse = cotis.reduce((s, x) => s + Number(x.verse || 0), 0);
      const apportsSpDons = totalSponsors + totalDons;

      const spEdit = editingSponsorIdx !== null ? sponsors[editingSponsorIdx] : null;

      return `
        <div class="kpi-grid">
          <div class="kpi-card green"><div class="kpi-label">Entrées caisse</div><div class="kpi-value">${totalEntrees.toLocaleString()} F</div></div>
          <div class="kpi-card danger"><div class="kpi-label">Sorties caisse</div><div class="kpi-value">${totalSorties.toLocaleString()} F</div></div>
          <div class="kpi-card ${solde >= 0 ? "green" : "danger"}"><div class="kpi-label">Solde caisse</div><div class="kpi-value">${solde.toLocaleString()} F</div></div>
          <div class="kpi-card gold"><div class="kpi-label">Sponsors / Partenaires</div><div class="kpi-value">${totalSponsors.toLocaleString()} F</div></div>
          <div class="kpi-card"><div class="kpi-label">Dons matériels (est.)</div><div class="kpi-value">${totalDons.toLocaleString()} F</div></div>
          <div class="kpi-card green"><div class="kpi-label">Cotisations versées</div><div class="kpi-value">${totalCotisVerse.toLocaleString()} F</div></div>
          <div class="kpi-card gold"><div class="kpi-label">Total apports (Sp.+Dons)</div><div class="kpi-value">${apportsSpDons.toLocaleString()} F</div></div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Entrées & Sorties de caisse (avec Reçu / Décharge scanné)</h3></div>
          <form class="inline-form" onsubmit="addMouvementTreso(event)">
            <input name="date" type="date" required />
            <select name="type"><option value="Entrée">Entrée</option><option value="Sortie">Sortie</option></select>
            <input name="motif" placeholder="Motif" required />
            <input name="montant" type="number" placeholder="Montant (FCFA)" required />
            <input name="pieceRef" placeholder="N° Reçu / Décharge" />
            ${driveScanFieldHtml("lienJustificatif", "Lien scan reçu/décharge (https://...)", "", "Reçu / Décharge")}
            <button class="btn-primary" type="submit">+ Enregistrer</button>
          </form>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Type</th><th>Motif</th><th>Montant</th><th>Réf. Pièce</th><th>Scan Reçu / Décharge</th></tr></thead>
            <tbody>${mvt.length ? mvt.map((x) => `
              <tr>
                <td>${escapeHtml(x.date)}</td>
                <td><span class="badge ${x.type === "Entrée" ? "badge-green" : "badge-red"}">${escapeHtml(x.type)}</span></td>
                <td>${escapeHtml(x.motif)}</td>
                <td><strong>${Number(x.montant).toLocaleString()} F</strong></td>
                <td>${escapeHtml(x.pieceRef || "-")}</td>
                <td>${renderLinkOrDash(x.lienJustificatif, "Voir le scan")}</td>
              </tr>`).join("") : '<tr><td colspan="6">Aucun mouvement enregistré.</td></tr>'}
            </tbody>
          </table></div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Décisions de décaissements</h3></div>
          <form class="inline-form" onsubmit="addDecaissement(event)">
            <input name="date" type="date" required />
            <input name="demandeur" placeholder="Demandeur" required />
            <input name="motif" placeholder="Objet de la dépense" required />
            <input name="montant" type="number" placeholder="Montant (FCFA)" required />
            ${driveScanFieldHtml("lienDecharge", "Lien décharge signée (https://...)", "", "Décharge signée")}
            <button class="btn-primary" type="submit">+ Soumettre demande</button>
          </form>
          <div class="table-wrap"><table>
            <thead><tr><th>Date</th><th>Demandeur</th><th>Motif</th><th>Montant</th><th>Statut</th><th>Décharge</th><th>Décision</th></tr></thead>
            <tbody>${dec.length ? dec.map((d, idx) => `
              <tr>
                <td>${escapeHtml(d.date)}</td><td>${escapeHtml(d.demandeur)}</td><td>${escapeHtml(d.motif)}</td>
                <td><strong>${Number(d.montant).toLocaleString()} F</strong></td>
                <td><span class="badge ${d.statut === "Approuvé" ? "badge-green" : d.statut === "Refusé" ? "badge-red" : "badge-gold"}">${escapeHtml(d.statut)}</span></td>
                <td>${renderLinkOrDash(d.lienDecharge, "Décharge")}</td>
                <td>
                  <button class="btn-sm btn-ok" type="button" onclick="decideDecaissement(${idx}, 'Approuvé')">Approuver</button>
                  <button class="btn-sm btn-no" type="button" onclick="decideDecaissement(${idx}, 'Refusé')">Refuser</button>
                </td>
              </tr>`).join("") : '<tr><td colspan="7">Aucune demande de décaissement.</td></tr>'}
            </tbody>
          </table></div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Fondateurs & Cotisations</h3></div>
          <form class="inline-form" onsubmit="addCotisation(event)">
            <input name="fondateur" placeholder="Nom fondateur" required />
            <input name="mois" placeholder="Mois" required />
            <input name="promis" type="number" placeholder="Promis (FCFA)" required />
            <input name="verse" type="number" placeholder="Versé (FCFA)" required />
            <button class="btn-primary" type="submit">+ Enregistrer</button>
          </form>
          <div class="table-wrap"><table><thead><tr><th>Fondateur</th><th>Mois</th><th>Promis</th><th>Versé</th><th>Reste</th></tr></thead>
          <tbody>${cotis.map((c) => `<tr><td>${escapeHtml(c.fondateur)}</td><td>${escapeHtml(c.mois)}</td><td>${Number(c.promis).toLocaleString()} F</td><td>${Number(c.verse).toLocaleString()} F</td><td>${(c.promis - c.verse).toLocaleString()} F</td></tr>`).join("")}</tbody></table></div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3>Sponsors vs Partenaires</h3>
            ${editingSponsorIdx !== null ? `<button class="btn-sm" type="button" onclick="cancelEditSponsor()">Annuler édition</button>` : ""}
          </div>
          <form class="inline-form" onsubmit="saveSponsor(event)" style="margin-bottom:12px;">
            <input type="hidden" name="idx" value="${editingSponsorIdx !== null ? editingSponsorIdx : ""}" />
            <select name="categorie">
              <option value="Sponsor" ${!spEdit || spEdit.categorie === "Sponsor" ? "selected" : ""}>Sponsor</option>
              <option value="Partenaire" ${spEdit && spEdit.categorie === "Partenaire" ? "selected" : ""}>Partenaire</option>
            </select>
            <input name="nom" value="${escapeHtml(spEdit ? spEdit.nom : "")}" placeholder="Nom de la structure" required />
            <input name="montant" type="number" min="0" value="${spEdit ? Number(spEdit.montant || 0) : ""}" placeholder="Montant (FCFA)" required />
            <input name="duree" value="${escapeHtml(spEdit ? spEdit.duree : "")}" placeholder="Durée" required />
            <input name="echeance" type="date" value="${escapeHtml(spEdit ? spEdit.echeance : "")}" required />
            <input name="visibilite" value="${escapeHtml(spEdit ? spEdit.visibilite : "")}" placeholder="Visibilité / Appui" required />
            <button class="btn-primary" type="submit">${spEdit ? "Mettre à jour" : "+ Ajouter"}</button>
          </form>
          <div class="table-wrap"><table>
            <thead><tr><th>Catégorie</th><th>Nom</th><th>Montant</th><th>Durée</th><th>Échéance</th><th>Visibilité/Appui</th><th>Actions</th></tr></thead>
            <tbody>${sponsors.length ? sponsors.map((s, idx) => {
              const refSpo = `SPO-${idx}`;
              const dejaEnCaisse = mvt.some((x) => x.pieceRef === refSpo);
              return `
              <tr>
                <td><span class="badge badge-gold">${escapeHtml(s.categorie)}</span></td>
                <td>${escapeHtml(s.nom)}</td>
                <td>${Number(s.montant || 0).toLocaleString()} F</td>
                <td>${escapeHtml(s.duree)}</td>
                <td>${escapeHtml(s.echeance)}</td>
                <td>${escapeHtml(s.visibilite)}</td>
                <td style="display:flex;gap:4px;flex-wrap:wrap;">
                  ${Number(s.montant || 0) > 0 && !dejaEnCaisse
                    ? `<button class="btn-sm btn-ok" type="button" onclick="verserSponsorEnCaisse(${idx})">Encaisser</button>`
                    : dejaEnCaisse ? `<span class="badge badge-green">En caisse</span>` : ""}
                  <button class="btn-sm" type="button" onclick="editSponsor(${idx})">Modifier</button>
                  <button class="btn-sm btn-no" type="button" onclick="deleteSponsor(${idx})">Suppr.</button>
                </td>
              </tr>`;
            }).join("") : '<tr><td colspan="7">Aucun sponsor ou partenaire enregistré.</td></tr>'}
            </tbody>
          </table></div>
        </div>`;
    });
    return;
  }

  /* ===== CODES & RESET BASE ===== */
  if (activeTab === "securite") {
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Modifier le code d'un poste</h3></div>
        <p style="font-size:0.88rem;color:#555;margin-bottom:12px;">
          Chaque membre peut changer son propre code (en saisissant son code actuel). Le code général Bureau peut aussi réinitialiser un code en cas d'oubli.
        </p>
        <form onsubmit="updatePosteCode(event)" style="display:grid;gap:12px;max-width:440px;">
          <div class="form-group">
            <label for="sec_target">Poste / Accès à modifier</label>
            <select id="sec_target" name="target">
              <option value="president">Président</option>
              <option value="vp">Vice-Président</option>
              <option value="sg">Secrétaire Général</option>
              <option value="tresorier">Trésorier</option>
              <option value="partenaire">Partenaires / Sponsors</option>
              <option value="bureauMaster">Code général du Bureau</option>
            </select>
          </div>
          <div class="form-group">
            <label>Code actuel du poste (ou code général Bureau)</label>
            ${passwordFieldHtml("sec_old", "Code actuel", 'name="oldCode" required')}
          </div>
          <div class="form-group">
            <label>Nouveau code</label>
            ${passwordFieldHtml("sec_new", "Nouveau code (min. 4 caractères)", 'name="newCode" required')}
          </div>
          <button class="btn-primary" type="submit">Enregistrer le nouveau code</button>
          <div id="secMsg" class="error-msg"></div>
        </form>
      </div>

      <div class="panel" style="border:1px solid #fecaca;background:#fef2f2;">
        <div class="panel-header"><h3 style="color:#b91c1c;">Zone critique : Remise à zéro de la base</h3></div>
        <p style="font-size:0.88rem;color:#7f1d1d;margin-bottom:12px;">
          Efface toutes les données sur cet appareil et sur Firebase. Les codes d'accès sont conservés.
        </p>
        <form onsubmit="resetDatabase(event)" style="display:grid;gap:12px;max-width:440px;">
          <div class="form-group">
            <label>Confirmez avec le code général du Bureau</label>
            ${passwordFieldHtml("reset_master", "Code général du Bureau", 'name="masterCode" required')}
          </div>
          <button class="btn-primary" type="submit" style="background:#b91c1c;">Réinitialiser la base à zéro</button>
          <div id="resetMsg" class="error-msg"></div>
        </form>
      </div>`;
    return;
  }

  /* ===== ESPACE PRIVÉ PARTENAIRES & SPONSORS ===== */
  if (activeTab === "espace_partenaire") {
    const needle = normalizeText(currentUser.name);
    const mine = (db.sponsors || []).filter((s) => normalizeText(s.nom).includes(needle));
    const donsMine = (db.dons || []).filter((d) => normalizeText(d.donateur).includes(needle));

    const totalSponsor = mine.reduce((s, x) => s + Number(x.montant || 0), 0);
    const totalDons = donsMine.reduce((s, x) => s + Number(x.valeur || 0), 0);
    const totalGlobal = totalSponsor + totalDons;

    box.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card green">
          <div class="kpi-label">Total Conventions / Sponsoring</div>
          <div class="kpi-value">${totalSponsor.toLocaleString()} F</div>
        </div>
        <div class="kpi-card gold">
          <div class="kpi-label">Total Dons matériels (estimés)</div>
          <div class="kpi-value">${totalDons.toLocaleString()} F</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Cumul total de votre appui</div>
          <div class="kpi-value">${totalGlobal.toLocaleString()} F</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Espace Partenaire / Sponsor : ${escapeHtml(currentUser.name)}</h3></div>
        <p style="font-size:0.9rem;color:#555;margin-bottom:10px;">
          Cet espace est strictement réservé à votre partenariat avec EFAM FC (aucun accès aux données internes du Bureau).
        </p>
        <div class="table-wrap"><table>
          <thead><tr><th>Catégorie</th><th>Structure</th><th>Montant</th><th>Durée</th><th>Échéance</th><th>Visibilité / Appui</th></tr></thead>
          <tbody>${mine.length ? mine.map((s) => `
            <tr>
              <td><span class="badge badge-gold">${escapeHtml(s.categorie)}</span></td>
              <td>${escapeHtml(s.nom)}</td>
              <td><strong>${Number(s.montant || 0).toLocaleString()} F</strong></td>
              <td>${escapeHtml(s.duree)}</td>
              <td>${escapeHtml(s.echeance)}</td>
              <td>${escapeHtml(s.visibilite)}</td>
            </tr>`).join("") : '<tr><td colspan="6">Aucune convention enregistrée à ce nom.</td></tr>'}
          </tbody>
        </table></div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Vos dons & appuis matériels</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Nature</th><th>Quantité</th><th>Valeur estimée</th></tr></thead>
          <tbody>${donsMine.length ? donsMine.map((d) => `
            <tr>
              <td>${escapeHtml(d.date)}</td><td>${escapeHtml(d.nature)}</td>
              <td>${escapeHtml(d.quantite)}</td><td><strong>${Number(d.valeur || 0).toLocaleString()} F</strong></td>
            </tr>`).join("") : '<tr><td colspan="4">Aucun don enregistré à ce nom.</td></tr>'}
          </tbody>
        </table></div>
      </div>`;
    return;
  }

  if (activeTab === "docs_publics") {
    const publics = (db.documents || []).filter((d) =>
      ["Photos", "Vidéos", "Maillots", "Cérémonies", "Lieu"].includes(d.categorie)
    );
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Photos, Vidéos, Maillots, Cérémonies & Terrains</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Titre</th><th>Catégorie</th><th>Lien / Détails</th></tr></thead>
          <tbody>${publics.length ? publics.map((d) => `
            <tr>
              <td>${escapeHtml(d.titre)}</td><td>${escapeHtml(d.categorie)}</td>
              <td>${renderLinkOrDash(d.lien, "Ouvrir")}</td>
            </tr>`).join("") : '<tr><td colspan="3">Aucun média partagé pour le moment.</td></tr>'}
          </tbody>
        </table></div>
      </div>`;
    return;
  }

  if (activeTab === "msg_partenaire") {
    const mine = (db.contributions || []).filter((c) => normalizeText(c.auteur) === normalizeText(currentUser.name));
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Envoyer un message ou justificatif au Bureau</h3></div>
        <form class="inline-form" onsubmit="addContribution(event)">
          <select name="type"><option>Message Partenaire / Sponsor</option><option>Justificatif / Don</option><option>Demande de visibilité</option></select>
          ${driveScanFieldHtml("message", "Votre message ou lien Drive...", "", "Justificatif / Message")}
          <button class="btn-primary" type="submit">Envoyer</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Message</th><th>Statut</th></tr></thead>
        <tbody>${mine.length ? mine.map((c) => `<tr><td>${escapeHtml(c.date)}</td><td>${escapeHtml(c.type)}</td><td>${escapeHtml(c.message)}</td><td><span class="badge badge-gold">${escapeHtml(c.statut)}</span></td></tr>`).join("") : '<tr><td colspan="4">Aucun message envoyé.</td></tr>'}</tbody></table></div>
      </div>`;
    return;
  }

  /* ===== FONDATEUR ===== */
  if (activeTab === "apercu_fondateur") {
    const total = db.joueurs.length;
    const blessesEnCours = db.blessures.filter((b) => b.statut !== "Apte");
    const blessesBloques = blessesEnCours.filter((b) => !b.autorise).length;
    const moyGen = total ? (db.joueurs.reduce((s, j) => s + Number(j.moyenne), 0) / total).toFixed(1) : "0.0";
    const enCoursMatchs = db.matchs.filter((m) => m.statut === "En cours");
    const joues = db.matchs.length;
    const v = db.matchs.filter((m) => m.resultat === "V").length;
    const n = db.matchs.filter((m) => m.resultat === "N").length;
    const d = db.matchs.filter((m) => m.resultat === "D").length;
    const cotisVerse = db.cotisations.reduce((s, c) => s + Number(c.verse), 0);
    const donsTotal = db.dons.reduce((s, dn) => s + Number(dn.valeur), 0);

    box.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Effectif</div><div class="kpi-value">${total}</div></div>
        <div class="kpi-card danger"><div class="kpi-label">Blessés en cours</div><div class="kpi-value">${blessesEnCours.length} (${blessesBloques} bloq.)</div></div>
        <div class="kpi-card"><div class="kpi-label">Matchs joués</div><div class="kpi-value">${joues}</div></div>
        <div class="kpi-card gold"><div class="kpi-label">En cours</div><div class="kpi-value">${enCoursMatchs.length}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Victoires (V)</div><div class="kpi-value">${v}</div></div>
        <div class="kpi-card gold"><div class="kpi-label">Nuls (N)</div><div class="kpi-value">${n}</div></div>
        <div class="kpi-card danger"><div class="kpi-label">Défaites (D)</div><div class="kpi-value">${d}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Cotisations & Dons</div><div class="kpi-value">${(cotisVerse + donsTotal).toLocaleString()} F</div></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Blessures & Reprise (lecture)</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Joueur</th><th>Blessure</th><th>Lieu</th><th>Retour</th><th>Reprise</th></tr></thead>
          <tbody>${blessesEnCours.length ? blessesEnCours.map((b) => `
            <tr>
              <td>${escapeHtml(b.joueur)}</td><td>${escapeHtml(b.type)}</td><td>${escapeHtml(b.lieu)}</td><td>${escapeHtml(b.retour)}</td>
              <td><span class="badge ${b.autorise ? "badge-green" : "badge-red"}">${b.autorise ? "APTE" : "BLOQUÉ"}</span></td>
            </tr>`).join("") : '<tr><td colspan="5">Aucun joueur blessé en cours.</td></tr>'}
          </tbody>
        </table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Derniers matchs joués (Moyenne scolaire : ${moyGen}/20)</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Cat.</th><th>Adversaire</th><th>Score</th><th>Rés.</th></tr></thead>
          <tbody>${db.matchs.map((m) => `
            <tr>
              <td>${escapeHtml(m.date)}</td><td>${escapeHtml(m.categorie)}</td><td>${escapeHtml(m.adversaire)}</td>
              <td><strong>${escapeHtml(m.score)}</strong></td>
              <td><span class="badge ${matchBadgeClass(m.resultat)}">${escapeHtml(m.resultat)}</span></td>
            </tr>`).join("")}</tbody>
        </table></div>
      </div>`;
    return;
  }

  /* ===== JOUEURS & ACADÉMICIENS ===== */
  if (activeTab === "joueurs" || activeTab === "effectifs") {
    const canEdit = currentUser.role !== "fondateur" && currentUser.role !== "partenaire";
    const blessesEnCours = db.blessures.filter((b) => b.statut !== "Apte");
    const joueurEnEdition = canEdit && editingJoueurCode
      ? db.joueurs.find((x) => x.code === editingJoueurCode)
      : null;

    const previewButtonsHtml = (j) => {
      const sc = j.scans || {};
      const btns = SCAN_KEYS
        .filter((item) => Boolean(sc[item.key]))
        .map((item) => `
          <button class="btn-sm" type="button" onclick="openJoueurPiecePreview('${escapeHtml(j.code)}', '${item.key}', '${escapeHtml(item.label)}')">
            ${escapeHtml(item.label.split(" ")[0])}
          </button>`)
        .join(" ");
      return btns || `<span class="badge badge-red">Aucune pièce</span>`;
    };

    const dossierEditorHtml = joueurEnEdition ? `
      <div class="panel" style="border:1px solid #d1d5db;background:#f9fafb;margin-bottom:14px;">
        <div class="panel-header">
          <h3>Dossier & Pièces : ${escapeHtml(joueurEnEdition.code)} — ${escapeHtml(joueurEnEdition.nom)} ${escapeHtml(joueurEnEdition.prenoms)}</h3>
          <button class="btn-sm" type="button" onclick="closeJoueurDossier()">Fermer</button>
        </div>
        <form class="inline-form" onsubmit="saveJoueurDossier(event)">
          <input type="hidden" name="code" value="${escapeHtml(joueurEnEdition.code)}" />
          <input name="parentNom" value="${escapeHtml(joueurEnEdition.parentNom || "")}" placeholder="Nom du parent" required />
          <input name="parentTel" value="${escapeHtml(joueurEnEdition.parentTel || "")}" placeholder="Tél. du parent" required />
          <input name="dateExtrait" type="date" value="${escapeHtml(joueurEnEdition.dateExtrait || "")}" required />
          ${driveScanFieldHtml("dossierDrive", "Lien dossier Drive (optionnel)", joueurEnEdition.dossierDrive || "", "Dossier Drive joueur")}
          ${SCAN_KEYS.map((item) => directPieceFieldHtml(item.input, item.label, (joueurEnEdition.scans && joueurEnEdition.scans[item.key]) || "")).join("")}
          <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;">
            <input type="checkbox" name="autorisationParent" ${joueurEnEdition.autorisationParent ? "checked" : ""} /> Autorisation parentale signée
          </label>
          <button class="btn-primary" type="submit">Enregistrer le dossier</button>
        </form>
      </div>` : "";

    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Effectifs & Dossiers des Académiciens (${db.joueurs.length})</h3></div>
        ${dossierEditorHtml}
        ${canEdit ? `
        <form class="inline-form" onsubmit="addAcademicienComplet(event)" style="margin-bottom:14px;">
          <input name="nom" placeholder="Nom" required />
          <input name="prenoms" placeholder="Prénoms" required />
          <select name="categorie">${categoryOptionsHtml("U10")}</select>
          <input name="poste" placeholder="Poste" required />
          <input name="ecole" placeholder="École" required />
          <input name="classe" placeholder="Classe" required />
          <input name="presence" type="number" min="0" max="100" value="90" placeholder="% Présence" />
          <input name="moyenne" type="number" step="0.1" min="0" max="20" value="12" placeholder="Moyenne /20" />
          <input name="parentNom" placeholder="Nom du parent" required />
          <input name="parentTel" placeholder="Tél. du parent" required />
          <input name="dateExtrait" type="date" title="Date de l'extrait de naissance (doit avoir moins de 6 mois)" required />
          ${driveScanFieldHtml("dossierDrive", "Lien dossier Drive (optionnel)", "", "Dossier Drive joueur")}
          ${SCAN_KEYS.map((item) => directPieceFieldHtml(item.input, item.label, "")).join("")}
          <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;">
            <input type="checkbox" name="autorisationParent" required /> Autorisation parentale signée
          </label>
          <button class="btn-primary" type="submit">+ Inscrire académicien</button>
        </form>` : ""}
        <div class="table-wrap"><table>
          <thead><tr><th>Code</th><th>Nom</th><th>Cat.</th><th>Parent</th><th>Extrait (&lt;6m)</th><th>Pièces directes</th><th>Scolaire</th><th>Drive</th>${canEdit ? "<th>Action</th>" : ""}</tr></thead>
          <tbody>${db.joueurs.map((j) => {
            const sc = j.scans || {};
            const countScans = SCAN_KEYS.filter((item) => Boolean(sc[item.key])).length;
            const extraitValide = j.extraitOk !== undefined ? j.extraitOk : isExtraitMoinsDe6Mois(j.dateExtrait);
            const driveBadge = j.dossierDrive
              ? `<a href="${escapeHtml(j.dossierDrive)}" target="_blank" rel="noopener" class="badge badge-green">Drive</a>`
              : `<span class="badge ${countScans === 6 ? "badge-green" : "badge-gold"}">${countScans}/6</span>`;
            return `
            <tr>
              <td><strong>${escapeHtml(j.code)}</strong></td>
              <td>${escapeHtml(j.nom)} ${escapeHtml(j.prenoms)}</td>
              <td>${escapeHtml(j.categorie)}</td>
              <td>${escapeHtml(j.parentNom || "-")}<br><small>${escapeHtml(j.parentTel || "")}</small></td>
              <td><span class="badge ${extraitValide ? "badge-green" : "badge-red"}">${extraitValide ? "OK" : "Expiré / KO"}</span></td>
              <td style="display:flex;gap:4px;flex-wrap:wrap;max-width:260px;">${previewButtonsHtml(j)}</td>
              <td><span class="badge ${j.moyenne < 10 ? "badge-red" : "badge-gold"}">${j.moyenne}/20</span></td>
              <td>${driveBadge}</td>
              ${canEdit ? `<td><button class="btn-sm" type="button" onclick="openJoueurDossier('${escapeHtml(j.code)}')">Dossier</button></td>` : ""}
            </tr>`;
          }).join("")}</tbody>
        </table></div>
      </div>
      ${!canEdit ? `
      <div class="panel">
        <div class="panel-header"><h3>Joueurs blessés en cours (${blessesEnCours.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Joueur</th><th>Blessure</th><th>Lieu</th><th>Retour</th><th>Reprise</th></tr></thead>
          <tbody>${blessesEnCours.length ? blessesEnCours.map((b) => `
            <tr>
              <td>${escapeHtml(b.joueur)}</td><td>${escapeHtml(b.type)}</td><td>${escapeHtml(b.lieu)}</td><td>${escapeHtml(b.retour)}</td>
              <td><span class="badge ${b.autorise ? "badge-green" : "badge-red"}">${b.autorise ? "APTE" : "BLOQUÉ"}</span></td>
            </tr>`).join("") : '<tr><td colspan="5">Aucun joueur blessé en cours.</td></tr>'}
          </tbody>
        </table></div>
      </div>` : ""}`;
    return;
  }

  /* ===== MATCHS ===== */
  if (activeTab === "matchs") {
    const canEdit = currentUser.role !== "fondateur" && currentUser.role !== "partenaire";
    const filteredMatchs = matchResultFilter === "ALL" ? db.matchs : db.matchs.filter((m) => m.resultat === matchResultFilter);
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Résultats des matchs</h3></div>
        ${canEdit ? `
        <form class="inline-form" onsubmit="addMatch(event)">
          <input name="date" type="date" required />
          <select name="categorie">${categoryOptionsHtml("U10")}</select>
          <input name="adversaire" placeholder="Adversaire" required />
          <input name="score" placeholder="Score (ex: 2-1)" required />
          <select name="resultat"><option value="V">Victoire</option><option value="N">Nul</option><option value="D">Défaite</option></select>
          <select name="statut"><option value="Terminé">Terminé</option><option value="En cours">En cours</option></select>
          <button class="btn-primary" type="submit">+ Ajouter match</button>
        </form>` : `
        <div class="sub-tabs" style="margin-bottom:10px;flex-wrap:wrap;gap:6px;">
          <button class="nav-btn ${matchResultFilter === "ALL" ? "active" : ""}" type="button" onclick="setMatchFilter('ALL')">Tous (${db.matchs.length})</button>
          <button class="nav-btn ${matchResultFilter === "V" ? "active" : ""}" type="button" onclick="setMatchFilter('V')">Victoires (${db.matchs.filter((m) => m.resultat === "V").length})</button>
          <button class="nav-btn ${matchResultFilter === "N" ? "active" : ""}" type="button" onclick="setMatchFilter('N')">Nuls (${db.matchs.filter((m) => m.resultat === "N").length})</button>
          <button class="nav-btn ${matchResultFilter === "D" ? "active" : ""}" type="button" onclick="setMatchFilter('D')">Défaites (${db.matchs.filter((m) => m.resultat === "D").length})</button>
        </div>`}
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Cat.</th><th>Adversaire</th><th>Score</th><th>Statut</th><th>Rés.</th></tr></thead>
        <tbody>${filteredMatchs.length ? filteredMatchs.map((m) => `
          <tr>
            <td>${escapeHtml(m.date)}</td><td>${escapeHtml(m.categorie)}</td><td>${escapeHtml(m.adversaire)}</td>
            <td><strong>${escapeHtml(m.score)}</strong></td><td>${escapeHtml(m.statut || "Terminé")}</td>
            <td><span class="badge ${matchBadgeClass(m.resultat)}">${escapeHtml(m.resultat)}</span></td>
          </tr>`).join("") : '<tr><td colspan="6">Aucun match pour ce filtre.</td></tr>'}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Performances individuelles</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Joueur</th><th>Cat.</th><th>Min.</th><th>Buts</th><th>Passes</th><th>Note/10</th></tr></thead>
        <tbody>${db.performances.map((p) => `<tr><td>${escapeHtml(p.joueur)}</td><td>${escapeHtml(p.categorie)}</td><td>${p.minutes}</td><td>${p.buts}</td><td>${p.passes}</td><td><strong>${p.note}</strong></td></tr>`).join("")}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "scolaire_obj") {
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Suivi scolaire (lecture)</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Trimestre</th><th>Joueur</th><th>École / Classe</th><th>Moyenne</th><th>Tendance</th></tr></thead>
        <tbody>${db.scolaire.map((s) => `<tr><td>${escapeHtml(s.trimestre)}</td><td>${escapeHtml(s.joueur)}</td><td>${escapeHtml(s.ecole)} (${escapeHtml(s.classe)})</td><td><span class="badge ${s.moyenne < 10 ? "badge-red" : "badge-green"}">${s.moyenne}/20</span></td><td>${escapeHtml(s.tendance)}</td></tr>`).join("")}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Objectifs de l'année</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Domaine</th><th>Objectif</th><th>Resp.</th><th>Échéance</th><th>Avancement</th></tr></thead>
        <tbody>${db.objectifs.map((o) => `<tr><td>${escapeHtml(o.domaine)}</td><td>${escapeHtml(o.titre)}</td><td>${escapeHtml(o.responsable)}</td><td>${escapeHtml(o.echeance)}</td><td><strong>${o.avancement}%</strong></td></tr>`).join("")}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "cotisations") {
    const mine = db.cotisations.filter((c) => normalizeText(c.fondateur).includes(normalizeText(currentUser.name)));
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Mes cotisations (${escapeHtml(currentUser.name)})</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Mois</th><th>Promis</th><th>Versé</th><th>Reste</th></tr></thead>
        <tbody>${mine.length ? mine.map((c) => `<tr><td>${escapeHtml(c.mois)}</td><td>${Number(c.promis).toLocaleString()} F</td><td>${Number(c.verse).toLocaleString()} F</td><td>${(c.promis - c.verse).toLocaleString()} F</td></tr>`).join("") : '<tr><td colspan="4">Aucune cotisation enregistrée à ce nom.</td></tr>'}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Changer mon code PIN personnel</h3></div>
        <form onsubmit="updateMyFondateurPin(event)" style="display:grid;gap:10px;max-width:360px;">
          <div class="form-group">
            <label>PIN actuel</label>
            ${passwordFieldHtml("fpin_old", "PIN actuel", 'name="oldPin" inputmode="numeric" required')}
          </div>
          <div class="form-group">
            <label>Nouveau PIN (4 à 6 chiffres)</label>
            ${passwordFieldHtml("fpin_new", "Nouveau PIN", 'name="newPin" inputmode="numeric" maxlength="6" required')}
          </div>
          <button class="btn-primary" type="submit">Enregistrer mon nouveau PIN</button>
          <div id="fpinMsg" class="error-msg"></div>
        </form>
      </div>`;
    return;
  }

  if (activeTab === "contribuer") {
    const mine = (db.contributions || []).filter((c) => normalizeText(c.auteur) === normalizeText(currentUser.name));
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Donner une information au Bureau</h3></div>
        <form class="inline-form" onsubmit="addContribution(event)">
          <select name="type"><option>Signalement joueur</option><option>Info cotisation / don</option><option>Proposition / Réunion</option></select>
          ${driveScanFieldHtml("message", "Votre information ou lien Drive...", "", "Information / Justificatif")}
          <button class="btn-primary" type="submit">Envoyer au Bureau</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Message</th><th>Statut</th></tr></thead>
        <tbody>${mine.length ? mine.map((c) => `<tr><td>${escapeHtml(c.date)}</td><td>${escapeHtml(c.type)}</td><td>${escapeHtml(c.message)}</td><td><span class="badge badge-gold">${escapeHtml(c.statut)}</span></td></tr>`).join("") : '<tr><td colspan="4">Aucun envoi pour le moment.</td></tr>'}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "reunions") {
    const types = ["Parents", "Joueurs", "Fondateurs", "Sponsors & partenaires"];
    const rows = db.reunions.filter((r) => r.type === meetingFilter);
    const docsFiltered = (db.documents || []).filter((d) => docCategoryFilter === "ALL" || d.categorie === docCategoryFilter);
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Registres de réunions</h3></div>
        <div class="sub-tabs">${types.map((t) => `<button class="nav-btn ${t === meetingFilter ? "active" : ""}" onclick="setMeetingFilter('${t}')">${t}</button>`).join("")}</div>
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Objet</th><th>Présents</th><th>Décisions</th></tr></thead>
        <tbody>${rows.length ? rows.map((r) => `<tr><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.objet)}</td><td>${escapeHtml(r.presents)}</td><td>${escapeHtml(r.decisions)}</td></tr>`).join("") : '<tr><td colspan="4">Aucune réunion enregistrée.</td></tr>'}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Ajouter un document, photo, maillot ou vidéo (Drive)</h3></div>
        <form class="inline-form" onsubmit="addDocument(event)">
          <input name="titre" placeholder="Titre" required />
          <select name="categorie">
            <option>Administratif</option>
            <option>Photos</option>
            <option>Vidéos</option>
            <option>Maillots</option>
            <option>Cérémonies</option>
            <option>Lieu</option>
            <option>Autre</option>
          </select>
          ${driveScanFieldHtml("lien", "Lien Google Drive (https://...)", "", "Document Drive")}
          <button class="btn-primary" type="submit">+ Enregistrer le lien</button>
        </form>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Documents, Lieux & Photos existants</h3></div>
        <div class="sub-tabs" style="margin-bottom:10px;flex-wrap:wrap;gap:6px;">
          ${["ALL", "Photos", "Vidéos", "Maillots", "Cérémonies", "Administratif", "Lieu"].map((cat) => `
            <button class="nav-btn ${docCategoryFilter === cat ? "active" : ""}" type="button" onclick="setDocCategoryFilter('${cat}')">
              ${cat === "ALL" ? "Tout" : cat}
            </button>`).join("")}
        </div>
        <div class="table-wrap"><table><thead><tr><th>Titre</th><th>Catégorie</th><th>Lien / Détails</th></tr></thead>
        <tbody>${docsFiltered.length ? docsFiltered.map((d) => `<tr><td>${escapeHtml(d.titre)}</td><td>${escapeHtml(d.categorie)}</td><td>${renderLinkOrDash(d.lien, "Ouvrir")}</td></tr>`).join("") : '<tr><td colspan="3">Aucun élément dans cette catégorie.</td></tr>'}</tbody></table></div>
      </div>`;
  }
}

/* =========================================================
   5. ACTIONS & FORMULAIRES
   ========================================================= */
window.setMeetingFilter = function (t) { meetingFilter = t; renderView(); };
window.setDocCategoryFilter = function (cat) { docCategoryFilter = cat; renderView(); };
window.setMatchFilter = function (f) { matchResultFilter = f; renderView(); };

window.updateMyFondateurPin = function (e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "fondateur") return;
  const f = new FormData(e.target);
  const oldPin = String(f.get("oldPin") || "").trim();
  const newPin = String(f.get("newPin") || "").trim();
  const msg = document.getElementById("fpinMsg");

  if (oldPin !== getFondateurPin(currentUser.name)) {
    msg.style.color = "#b91c1c";
    msg.textContent = "PIN actuel incorrect.";
    return;
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Le nouveau PIN doit contenir entre 4 et 6 chiffres.";
    return;
  }
  if (!db.fondateurPins) db.fondateurPins = {};
  db.fondateurPins[currentUser.name] = newPin;
  saveDB();
  e.target.reset();
  msg.style.color = "#15803d";
  msg.textContent = "Votre code PIN personnel a été mis à jour.";
};

window.editSponsor = function (idx) {
  if (!currentUser || currentUser.role !== "bureau") return;
  editingSponsorIdx = idx;
  renderView();
};

window.cancelEditSponsor = function () {
  editingSponsorIdx = null;
  renderView();
};

window.saveSponsor = function (e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "bureau") return;
  const f = new FormData(e.target);
  const idxRaw = String(f.get("idx") ?? "").trim();
  const entry = {
    categorie: String(f.get("categorie") || "Sponsor"),
    nom: String(f.get("nom") || "").trim(),
    montant: Number(f.get("montant") || 0),
    duree: String(f.get("duree") || "").trim(),
    echeance: String(f.get("echeance") || "").trim(),
    visibilite: String(f.get("visibilite") || "").trim()
  };

  if (!db.sponsors) db.sponsors = [];
  if (idxRaw !== "" && db.sponsors[Number(idxRaw)]) {
    db.sponsors[Number(idxRaw)] = entry;
  } else {
    db.sponsors.unshift(entry);
  }
  editingSponsorIdx = null;
  saveDB();
  renderView();
};

window.verserSponsorEnCaisse = function (idx) {
  if (!currentUser || currentUser.role !== "bureau") return;
  const s = (db.sponsors || [])[idx];
  if (!s || Number(s.montant || 0) <= 0) return;

  const refSpo = `SPO-${idx}`;
  if (!db.tresorerieMouvements) db.tresorerieMouvements = [];
  if (db.tresorerieMouvements.some((x) => x.pieceRef === refSpo)) return;

  db.tresorerieMouvements.unshift({
    date: new Date().toISOString().slice(0, 10),
    type: "Entrée",
    motif: `Apport ${s.categorie.toLowerCase()} : ${s.nom}`,
    montant: Number(s.montant || 0),
    pieceRef: refSpo,
    lienJustificatif: ""
  });
  saveDB();
  renderView();
};

window.deleteSponsor = function (idx) {
  if (!currentUser || currentUser.role !== "bureau") return;
  if (!db.sponsors || !db.sponsors[idx]) return;
  if (!window.confirm(`Supprimer « ${db.sponsors[idx].nom} » ?`)) return;
  db.sponsors.splice(idx, 1);
  if (editingSponsorIdx === idx) editingSponsorIdx = null;
  saveDB();
  renderView();
};

window.openJoueurDossier = function (code) {
  editingJoueurCode = code;
  renderView();
};

window.closeJoueurDossier = function () {
  editingJoueurCode = null;
  renderView();
};

window.saveJoueurDossier = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const code = String(f.get("code") || "");
  const j = (db.joueurs || []).find((x) => x.code === code);
  if (!j) return;

  const dateExtrait = String(f.get("dateExtrait") || "");
  const extraitOk = isExtraitMoinsDe6Mois(dateExtrait);
  const autorisationParent = f.get("autorisationParent") === "on";
  const dossierDrive = String(f.get("dossierDrive") || "").trim();
  const scans = {
    photo: String(f.get("scanPhoto") || "").trim(),
    extraitNaissance: String(f.get("scanExtrait") || "").trim(),
    bulletin: String(f.get("scanBulletin") || "").trim(),
    bilanSante: String(f.get("scanSante") || "").trim(),
    pieceScolaire: String(f.get("scanScolaire") || "").trim(),
    pieceIdentiteParent: String(f.get("scanParentId") || "").trim()
  };
  const tousScansOk = Boolean(dossierDrive) || Object.values(scans).every(Boolean);

  j.parentNom = String(f.get("parentNom") || "").trim();
  j.parentTel = String(f.get("parentTel") || "").trim();
  j.dateExtrait = dateExtrait;
  j.extraitOk = extraitOk;
  j.autorisationParent = autorisationParent;
  j.dossierDrive = dossierDrive;
  j.scans = scans;
  j.docsOk = tousScansOk && extraitOk && autorisationParent;

  editingJoueurCode = null;
  saveDB();
  renderView();
};

window.updatePosteCode = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const target = String(f.get("target") || "");
  const oldCode = String(f.get("oldCode") || "").trim();
  const newCode = String(f.get("newCode") || "").trim();
  const msg = document.getElementById("secMsg");

  if (!db.security || !(target in DEFAULT_SECURITY)) return;
  const authorized = oldCode === getCode(target) || oldCode === getCode("bureauMaster");
  if (!authorized) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Code actuel incorrect.";
    return;
  }
  if (newCode.length < 4) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Le nouveau code doit contenir au moins 4 caractères.";
    return;
  }
  db.security[target] = newCode;
  unlockedPostes.delete(target);
  saveDB();
  e.target.reset();
  msg.style.color = "#15803d";
  msg.textContent = "Code mis à jour et synchronisé.";
};

window.resetDatabase = function (e) {
  e.preventDefault();
  if (!currentUser || currentUser.role !== "bureau") return;

  const f = new FormData(e.target);
  const masterCode = String(f.get("masterCode") || "").trim();
  const msg = document.getElementById("resetMsg");

  if (masterCode !== getCode("bureauMaster")) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Code général du Bureau incorrect.";
    return;
  }

  const confirmed = window.confirm(
    "Attention : toutes les données (joueurs, matchs, cotisations, trésorerie, documents...) seront définitivement effacées pour toute l'équipe. Continuer ?"
  );
  if (!confirmed) return;

  const keptSecurity = { ...DEFAULT_SECURITY, ...(db.security || {}) };
  const keptPins = { ...(db.fondateurPins || {}) };
  db = {
    security: keptSecurity,
    fondateurPins: keptPins,
    joueurs: [],
    blessures: [],
    transferts: [],
    scolaire: [],
    matchs: [],
    performances: [],
    cotisations: [],
    tresorerieMouvements: [],
    decaissements: [],
    sponsors: [],
    dons: [],
    reunions: [],
    objectifs: [],
    documents: [],
    contributions: []
  };

  editingJoueurCode = null;
  editingSponsorIdx = null;
  saveDB();
  e.target.reset();
  msg.style.color = "#15803d";
  msg.textContent = "Base remise à zéro et synchronisée (codes et PIN conservés).";
  renderView();
};

window.bumpObjectif = function (idx) {
  if (currentUser.role !== "bureau") return;
  const cur = Number(db.objectifs[idx].avancement) || 0;
  db.objectifs[idx].avancement = cur >= 100 ? 0 : Math.min(100, cur + 10);
  saveDB(); renderView();
};

window.addAcademicienComplet = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const autorisationParent = f.get("autorisationParent") === "on";
  if (!autorisationParent) {
    alert("L'autorisation parentale est obligatoire pour inscrire l'académicien.");
    return;
  }
  const dateExtrait = String(f.get("dateExtrait") || "");
  const extraitOk = isExtraitMoinsDe6Mois(dateExtrait);
  const dossierDrive = String(f.get("dossierDrive") || "").trim();
  const scans = {
    photo: String(f.get("scanPhoto") || "").trim(),
    extraitNaissance: String(f.get("scanExtrait") || "").trim(),
    bulletin: String(f.get("scanBulletin") || "").trim(),
    bilanSante: String(f.get("scanSante") || "").trim(),
    pieceScolaire: String(f.get("scanScolaire") || "").trim(),
    pieceIdentiteParent: String(f.get("scanParentId") || "").trim()
  };
  const tousScansOk = Boolean(dossierDrive) || Object.values(scans).every(Boolean);
  const code = "EFAM-" + String(db.joueurs.length + 1).padStart(3, "0");
  const moy = Number(f.get("moyenne"));

  db.joueurs.push({
    code,
    nom: String(f.get("nom") || "").trim(),
    prenoms: String(f.get("prenoms") || "").trim(),
    categorie: f.get("categorie"),
    poste: String(f.get("poste") || "").trim(),
    ecole: String(f.get("ecole") || "").trim(),
    classe: String(f.get("classe") || "").trim(),
    presence: Number(f.get("presence")),
    moyenne: moy,
    tendance: moy >= 10 ? "Stable" : "Baisse",
    statut: "Apte",
    parentNom: String(f.get("parentNom") || "").trim(),
    parentTel: String(f.get("parentTel") || "").trim(),
    autorisationParent: true,
    dateExtrait,
    extraitOk,
    dossierDrive,
    scans,
    docsOk: tousScansOk && extraitOk
  });
  saveDB(); renderView();
};

window.addJoueur = window.addAcademicienComplet;

window.addMatch = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  db.matchs.unshift({
    date: f.get("date"), categorie: f.get("categorie"), adversaire: f.get("adversaire"),
    score: f.get("score"), resultat: f.get("resultat"), statut: f.get("statut") || "Terminé"
  });
  saveDB(); renderView();
};

window.addMouvementTreso = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  if (!db.tresorerieMouvements) db.tresorerieMouvements = [];
  db.tresorerieMouvements.unshift({
    date: f.get("date") || new Date().toISOString().slice(0, 10),
    type: f.get("type"),
    motif: String(f.get("motif") || "").trim(),
    montant: Number(f.get("montant") || 0),
    pieceRef: String(f.get("pieceRef") || "").trim(),
    lienJustificatif: String(f.get("lienJustificatif") || "").trim()
  });
  saveDB(); renderView();
};

window.addDecaissement = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  if (!db.decaissements) db.decaissements = [];
  db.decaissements.unshift({
    date: f.get("date") || new Date().toISOString().slice(0, 10),
    demandeur: String(f.get("demandeur") || "").trim(),
    motif: String(f.get("motif") || "").trim(),
    montant: Number(f.get("montant") || 0),
    statut: "En attente",
    validePar: "",
    lienDecharge: String(f.get("lienDecharge") || "").trim()
  });
  saveDB(); renderView();
};

window.decideDecaissement = function (idx, statut) {
  if (!currentUser || currentUser.role !== "bureau") return;
  if (!db.decaissements || !db.decaissements[idx]) return;
  db.decaissements[idx].statut = statut;
  db.decaissements[idx].validePar = currentUser.name;
  saveDB(); renderView();
};

window.addCotisation = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  db.cotisations.push({
    fondateur: f.get("fondateur"), mois: f.get("mois"),
    promis: Number(f.get("promis")), verse: Number(f.get("verse"))
  });
  saveDB(); renderView();
};

window.addBlessure = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  db.blessures.unshift({
    joueur: f.get("joueur"), type: f.get("type"), lieu: f.get("lieu"),
    cout: Number(f.get("cout")), retour: f.get("retour"),
    statut: "En soins", autorise: f.get("autorise") === "true"
  });
  saveDB(); renderView();
};

window.addContribution = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  if (!db.contributions) db.contributions = [];
  db.contributions.unshift({
    date: new Date().toISOString().slice(0, 10),
    auteur: currentUser.name, type: f.get("type"),
    message: f.get("message"), statut: "En attente"
  });
  saveDB(); renderView();
};

window.decideContrib = function (idx, status) {
  if (currentUser.role !== "bureau") return;
  db.contributions[idx].statut = status;
  saveDB(); renderView();
};

window.addDocument = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  if (!db.documents) db.documents = [];
  db.documents.unshift({
    titre: String(f.get("titre") || "").trim(),
    categorie: String(f.get("categorie") || "Autre").trim(),
    lien: String(f.get("lien") || "").trim()
  });
  saveDB(); renderView();
};

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

syncFromCloud();
