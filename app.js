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
   2. CODES PAR DÉFAUT (modifiables depuis l'onglet Sécurité)
   ========================================================= */
const DEFAULT_SECURITY = {
  bureauMaster: "EFAM2026",
  tresorier: "TRES2026"
};

/* =========================================================
   3. ÉTAT & BASE DE DONNÉES
   ========================================================= */
let currentUser = null;
let tresorierUnlocked = false;
let activeTab = "president";
let loginRole = "bureau";
let meetingFilter = "Parents";
let matchResultFilter = "ALL"; // ALL | V | N | D

const DEFAULT_DB = {
  security: { ...DEFAULT_SECURITY },
  joueurs: [
    {
      code: "EFAM-001", nom: "Kouamé", prenoms: "Yao Junior", categorie: "U17",
      poste: "Attaquant", ecole: "Lycée Moderne 1", classe: "3e",
      presence: 88, moyenne: 12.5, tendance: "Progrès", statut: "Apte", docsOk: true
    },
    {
      code: "EFAM-002", nom: "Koné", prenoms: "Ibrahim", categorie: "U15",
      poste: "Milieu", ecole: "Collège Espoir", classe: "5e",
      presence: 64, moyenne: 9.2, tendance: "Baisse", statut: "En soins", docsOk: false
    }
  ],
  blessures: [
    { joueur: "EFAM-002 Koné Ibrahim", type: "Entorse cheville", lieu: "CHR Bouaflé", cout: 25000, retour: "2027-01-10", statut: "En soins", autorise: false }
  ],
  transferts: [
    { sens: "Arrivée", joueur: "EFAM-001 Kouamé Yao Junior", club: "École Quartier", date: "2024-09-10", indemnite: 0, revente: 0 }
  ],
  scolaire: [
    { trimestre: "T1 2026-2027", joueur: "EFAM-001 Kouamé Yao Junior", ecole: "Lycée Moderne 1", classe: "3e", moyenne: 12.5, tendance: "Progrès" },
    { trimestre: "T1 2026-2027", joueur: "EFAM-002 Koné Ibrahim", ecole: "Collège Espoir", classe: "5e", moyenne: 9.2, tendance: "Baisse" }
  ],
  matchs: [
    { date: "2026-12-20", categorie: "U17", adversaire: "AS Bouaflé", score: "3 - 1", resultat: "V", statut: "Terminé" }
  ],
  performances: [
    { joueur: "EFAM-001 Kouamé Yao Junior", categorie: "U17", minutes: 540, buts: 6, passes: 3, note: 8.1 }
  ],
  cotisations: [
    { fondateur: "Kouassi Jean", promis: 100000, verse: 75000, mois: "Décembre 2026" },
    { fondateur: "Akaffou Franck", promis: 150000, verse: 150000, mois: "Décembre 2026" }
  ],
  sponsors: [
    { categorie: "Sponsor", nom: "Atelier Sport Plus", montant: 500000, duree: "12 mois", echeance: "2027-06-30", visibilite: "Maillot" },
    { categorie: "Partenaire", nom: "Mairie de Bouaflé", montant: 0, duree: "24 mois", echeance: "2028-01-01", visibilite: "Convention terrain" }
  ],
  dons: [
    { date: "2026-12-01", donateur: "M. Diallo", nature: "10 ballons", quantite: 10, valeur: 120000, remercie: true }
  ],
  reunions: [
    { type: "Parents", date: "2026-12-10", objet: "Suivi scolaire T1", presents: "18 parents", decisions: "Soutien U15" },
    { type: "Fondateurs", date: "2026-12-18", objet: "AG Saison 2027", presents: "14 fondateurs", decisions: "Budget adopté" }
  ],
  objectifs: [
    { domaine: "Scolaire", titre: "80% des académiciens > 10/20", responsable: "SG", echeance: "2027-07-01", avancement: 65 }
  ],
  documents: [
    { titre: "Statuts EFAM FC", categorie: "Administratif", lien: "https://drive.google.com/" },
    { titre: "Stade Municipal Bouaflé", categorie: "Lieu", lien: "Mar-Jeu 15h30 • Bon état" },
    { titre: "Photos U17 vs AS Bouaflé", categorie: "Photos", lien: "https://drive.google.com/" }
  ],
  contributions: []
};

let db = JSON.parse(localStorage.getItem("efam_db_v3")) || DEFAULT_DB;
if (!db.security) db.security = { ...DEFAULT_SECURITY };

function getMasterCode() {
  return (db.security && db.security.bureauMaster) || DEFAULT_SECURITY.bureauMaster;
}
function getTresorierCode() {
  return (db.security && db.security.tresorier) || DEFAULT_SECURITY.tresorier;
}

window.togglePwd = function (inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPwd = input.type === "password";
  input.type = isPwd ? "text" : "password";
  if (btn) btn.textContent = isPwd ? "🙈" : "👁";
};

function enhanceLoginPasswordUI() {
  const masterInput = document.getElementById("bureauMasterCode");
  if (masterInput && !masterInput.parentElement.classList.contains("password-wrap")) {
    const wrap = document.createElement("div");
    wrap.className = "password-wrap";
    wrap.style.cssText = "position:relative;display:flex;align-items:center;";
    masterInput.style.paddingRight = "42px";
    masterInput.parentNode.insertBefore(wrap, masterInput);
    wrap.appendChild(masterInput);

    const eye = document.createElement("button");
    eye.type = "button";
    eye.textContent = "👁";
    eye.title = "Afficher / masquer";
    eye.style.cssText = "position:absolute;right:6px;background:transparent;border:none;font-size:1.1rem;cursor:pointer;padding:4px 6px;";
    eye.onclick = () => window.togglePwd("bureauMasterCode", eye);
    wrap.appendChild(eye);
  }

  // Option B : masquer le choix de domaine sur l'écran de connexion s'il existe encore dans index.html
  const domSelect = document.getElementById("bureauDomainSelect");
  const domCode = document.getElementById("bureauDomainCode");
  if (domSelect) {
    const label = domSelect.previousElementSibling;
    domSelect.style.display = "none";
    if (label && label.tagName === "LABEL") label.style.display = "none";
  }
  if (domCode) {
    const label = domCode.previousElementSibling;
    domCode.style.display = "none";
    if (label && label.tagName === "LABEL") label.style.display = "none";
  }
}

function setSyncText(text) {
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = text;
}

function saveDB() {
  localStorage.setItem("efam_db_v3", JSON.stringify(db));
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
  if (!fbDb) return;
  const modeEl = document.getElementById("syncModeLabel");
  if (modeEl) modeEl.textContent = "Firebase connecté";

  fbDb.ref("efam_store/main").on(
    "value",
    (snap) => {
      const val = snap.val();
      if (val && val.payload) {
        db = { ...DEFAULT_DB, ...val.payload };
        if (!db.security) db.security = { ...DEFAULT_SECURITY };
        localStorage.setItem("efam_db_v3", JSON.stringify(db));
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
        if (!db.security) db.security = { ...DEFAULT_SECURITY };
        localStorage.setItem("efam_db_v3", JSON.stringify(db));
        setSyncText("● Synchronisé Firebase (manuel)");
        if (currentUser) renderView();
      }
    })
    .catch(() => setSyncText("⚠ Impossible de joindre Firebase"));
});

/* =========================================================
   4. CONNEXION (Option B : un seul code Bureau)
   ========================================================= */
document.querySelectorAll(".role-tabs button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".role-tabs button").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loginRole = btn.dataset.role;
    document.getElementById("bureauLoginFields").classList.toggle("hidden", loginRole !== "bureau");
    document.getElementById("fondateurLoginFields").classList.toggle("hidden", loginRole !== "fondateur");
    document.getElementById("staffLoginFields").classList.toggle("hidden", loginRole !== "staff");
    document.getElementById("loginError").textContent = "";
  });
});

document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const err = document.getElementById("loginError");
  err.textContent = "";
  tresorierUnlocked = false;

  if (loginRole === "bureau") {
    const master = document.getElementById("bureauMasterCode").value.trim();
    if (master !== getMasterCode()) {
      err.textContent = "Code d'accès général du Bureau incorrect.";
      return;
    }
    currentUser = { role: "bureau", name: "Bureau EFAM" };
  } else if (loginRole === "fondateur") {
    const name = document.getElementById("fondateurName").value.trim();
    if (!name) {
      err.textContent = "Veuillez entrer votre nom de fondateur.";
      return;
    }
    currentUser = { role: "fondateur", name };
  } else {
    const name = document.getElementById("staffName").value.trim() || "Coach / Staff";
    currentUser = { role: "staff", name };
  }

  matchResultFilter = "ALL";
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
  tresorierUnlocked = false;
  document.getElementById("bureauMasterCode").value = "";
  document.getElementById("appShell").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
});

function getTabs() {
  if (currentUser.role === "bureau") {
    const pending = (db.contributions || []).filter((c) => c.statut === "En attente").length;
    return [
      { id: "president", label: "Président (Synthèse)" },
      { id: "vp", label: "VP (Sport & Santé)" },
      { id: "sg", label: `SG (Validations${pending ? ` · ${pending}` : ""})` },
      { id: "tresorier", label: "Trésorier (Finances)" },
      { id: "joueurs", label: "Joueurs" },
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
  return [
    { id: "joueurs", label: "Saisie Joueurs / Santé" },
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
    <div class="password-wrap" style="position:relative;display:flex;align-items:center;">
      <input type="password" id="${id}" placeholder="${placeholder}" ${extraAttrs} style="width:100%;padding-right:42px;" />
      <button type="button" onclick="togglePwd('${id}', this)" title="Afficher / masquer"
        style="position:absolute;right:6px;background:transparent;border:none;font-size:1.1rem;cursor:pointer;padding:4px 6px;">👁</button>
    </div>`;
}

window.unlockTresorier = function () {
  const code = document.getElementById("unlock_tresorier").value.trim();
  const err = document.getElementById("unlockErr_tresorier");
  if (code !== getTresorierCode()) {
    err.textContent = "Code Trésorier incorrect.";
    return;
  }
  tresorierUnlocked = true;
  renderView();
};

function renderView() {
  const box = document.getElementById("viewContainer");

  if (activeTab === "president") {
    const total = db.joueurs.length;
    const blessesTotal = db.blessures.filter((b) => b.statut !== "Apte").length;
    const blessesBloques = db.blessures.filter((b) => !b.autorise).length;
    const presLow = db.joueurs.filter((j) => j.presence < 70);
    const scolLow = db.joueurs.filter((j) => j.moyenne < 10);
    const docsKo = db.joueurs.filter((j) => !j.docsOk);
    const pendingSg = (db.contributions || []).filter((c) => c.statut === "En attente").length;

    const cotisPromis = db.cotisations.reduce((s, c) => s + Number(c.promis), 0);
    const cotisVerse = db.cotisations.reduce((s, c) => s + Number(c.verse), 0);
    const resteCotis = Math.max(0, cotisPromis - cotisVerse);
    const donsTotal = db.dons.reduce((s, d) => s + Number(d.valeur), 0);
    const moyGen = total ? (db.joueurs.reduce((s, j) => s + Number(j.moyenne), 0) / total).toFixed(1) : "0.0";

    const v = db.matchs.filter((m) => m.resultat === "V").length;
    const n = db.matchs.filter((m) => m.resultat === "N").length;
    const d = db.matchs.filter((m) => m.resultat === "D").length;

    box.innerHTML = `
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
          <button class="nav-btn" type="button" onclick="switchTab('sg')">SG · ${pendingSg} validation(s) en attente</button>
          <button class="nav-btn" type="button" onclick="switchTab('vp')">VP · ${blessesBloques} joueur(s) bloqué(s)</button>
          <button class="nav-btn" type="button" onclick="switchTab('tresorier')">Trésorier · ${resteCotis.toLocaleString()} F restants</button>
          <button class="nav-btn" type="button" onclick="switchTab('matchs')">Matchs & Perf.</button>
          <button class="nav-btn" type="button" onclick="switchTab('reunions')">Réunions & Docs</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Alertes automatiques du Président</h3></div>
        <ul class="alert-list">
          ${pendingSg ? `<li>SG : ${pendingSg} info(s) fondateur(s) en attente de validation</li>` : ""}
          ${blessesBloques ? `<li>VP Santé : ${blessesBloques} joueur(s) sans autorisation médicale de reprise</li>` : ""}
          ${presLow.map((j) => `<li>Présence &lt; 70% : ${escapeHtml(j.code)} ${escapeHtml(j.nom)} (${j.presence}%)</li>`).join("")}
          ${scolLow.map((j) => `<li>Scolaire &lt; 10/20 : ${escapeHtml(j.code)} ${escapeHtml(j.nom)} (${j.moyenne})</li>`).join("")}
          ${docsKo.map((j) => `<li>Dossier incomplet : ${escapeHtml(j.code)} ${escapeHtml(j.nom)}</li>`).join("")}
          ${!pendingSg && !blessesBloques && !presLow.length && !scolLow.length && !docsKo.length ? '<li class="ok">Aucune alerte critique. Tout est au vert.</li>' : ""}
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
    return;
  }

  if (activeTab === "apercu_fondateur") {
    const total = db.joueurs.length;
    const blessesEnCours = db.blessures.filter((b) => b.statut !== "Apte");
    const blessesBloques = blessesEnCours.filter((b) => !b.autorise).length;
    const moyGen = total
      ? (db.joueurs.reduce((s, j) => s + Number(j.moyenne), 0) / total).toFixed(1)
      : "0.0";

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

      ${enCoursMatchs.length ? `
      <div class="panel">
        <div class="panel-header"><h3>Matchs en cours</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Cat.</th><th>Adversaire</th><th>Score</th><th>Statut</th></tr></thead>
          <tbody>${enCoursMatchs.map((m) => `
            <tr>
              <td>${escapeHtml(m.date)}</td><td>${escapeHtml(m.categorie)}</td><td>${escapeHtml(m.adversaire)}</td>
              <td><strong>${escapeHtml(m.score)}</strong></td><td><span class="badge badge-gold">EN COURS</span></td>
            </tr>`).join("")}</tbody>
        </table></div>
      </div>` : ""}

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

  if (activeTab === "vp") {
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Blessures & Santé (Autorisation médicale bloquante)</h3></div>
        <form class="inline-form" onsubmit="addBlessure(event)">
          <input name="joueur" placeholder="Joueur (ex: EFAM-002 Koné)" required />
          <input name="type" placeholder="Type blessure" required />
          <input name="lieu" placeholder="Lieu de soins" required />
          <input name="cout" type="number" placeholder="Coût (FCFA)" required />
          <input name="retour" type="date" required />
          <select name="autorise"><option value="false">Autorisation médecin : NON</option><option value="true">Autorisation médecin : OUI</option></select>
          <button class="btn-primary" type="submit">+ Déclarer</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>Joueur</th><th>Blessure</th><th>Lieu</th><th>Coût</th><th>Retour</th><th>Reprise</th></tr></thead>
        <tbody>${db.blessures.map((b) => `<tr><td>${escapeHtml(b.joueur)}</td><td>${escapeHtml(b.type)}</td><td>${escapeHtml(b.lieu)}</td><td>${Number(b.cout).toLocaleString()} F</td><td>${escapeHtml(b.retour)}</td><td><span class="badge ${b.autorise ? "badge-green" : "badge-red"}">${b.autorise ? "APTE" : "BLOQUÉ"}</span></td></tr>`).join("")}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "sg") {
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Validations des infos envoyées par les Fondateurs</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Fondateur</th><th>Type</th><th>Message</th><th>Statut</th><th>Action</th></tr></thead>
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
      </div>`;
    return;
  }

  if (activeTab === "tresorier") {
    if (!tresorierUnlocked) {
      box.innerHTML = `
        <div class="lock-box">
          <h4>Zone Finances protégée : Trésorier</h4>
          <p>Entrez le code Trésorier pour consulter ou modifier les cotisations et sponsors.</p>
          <div class="form-group">
            ${passwordFieldHtml("unlock_tresorier", "Code Trésorier")}
          </div>
          <button class="btn-primary" type="button" onclick="unlockTresorier()">Déverrouiller Trésorier</button>
          <div id="unlockErr_tresorier" class="error-msg"></div>
        </div>`;
      return;
    }

    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Fondateurs & Cotisations</h3></div>
        <form class="inline-form" onsubmit="addCotisation(event)">
          <input name="fondateur" placeholder="Nom fondateur" required />
          <input name="mois" placeholder="Mois (ex: Janvier 2027)" required />
          <input name="promis" type="number" placeholder="Promis (FCFA)" required />
          <input name="verse" type="number" placeholder="Versé (FCFA)" required />
          <button class="btn-primary" type="submit">+ Enregistrer</button>
        </form>
        <div class="table-wrap"><table><thead><tr><th>Fondateur</th><th>Mois</th><th>Promis</th><th>Versé</th><th>Reste</th></tr></thead>
        <tbody>${db.cotisations.map((c) => `<tr><td>${escapeHtml(c.fondateur)}</td><td>${escapeHtml(c.mois)}</td><td>${Number(c.promis).toLocaleString()} F</td><td>${Number(c.verse).toLocaleString()} F</td><td>${(c.promis - c.verse).toLocaleString()} F</td></tr>`).join("")}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Sponsors vs Partenaires</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Catégorie</th><th>Nom</th><th>Montant</th><th>Durée</th><th>Échéance</th><th>Visibilité/Appui</th></tr></thead>
        <tbody>${db.sponsors.map((s) => `<tr><td><span class="badge badge-gold">${escapeHtml(s.categorie)}</span></td><td>${escapeHtml(s.nom)}</td><td>${Number(s.montant).toLocaleString()} F</td><td>${escapeHtml(s.duree)}</td><td>${escapeHtml(s.echeance)}</td><td>${escapeHtml(s.visibilite)}</td></tr>`).join("")}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "securite") {
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Modifier les codes d'accès du Bureau</h3></div>
        <p style="font-size:0.9rem;color:#555;margin-bottom:12px;">
          Les nouveaux codes sont enregistrés immédiatement dans Firebase et s'appliquent à toute l'équipe.
        </p>
        <form onsubmit="updateSecurityCodes(event)" style="display:grid;gap:12px;max-width:420px;">
          <div class="form-group">
            <label>Code actuel du Bureau (obligatoire pour valider)</label>
            ${passwordFieldHtml("sec_current_master", "Code Bureau actuel", 'name="currentMaster" required')}
          </div>
          <div class="form-group">
            <label>Nouveau code général du Bureau (laisser vide si inchangé)</label>
            ${passwordFieldHtml("sec_new_master", "Nouveau code Bureau", 'name="newMaster"')}
          </div>
          <div class="form-group">
            <label>Nouveau code Trésorier (laisser vide si inchangé)</label>
            ${passwordFieldHtml("sec_new_tres", "Nouveau code Trésorier", 'name="newTres"')}
          </div>
          <button class="btn-primary" type="submit">Enregistrer les nouveaux codes</button>
          <div id="secMsg" class="error-msg" style="margin-top:4px;"></div>
        </form>
      </div>`;
    return;
  }

  if (activeTab === "joueurs" || activeTab === "effectifs") {
    const canEdit = currentUser.role !== "fondateur";
    const blessesEnCours = db.blessures.filter((b) => b.statut !== "Apte");
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Effectifs & Progression des Académiciens (${db.joueurs.length})</h3></div>
        ${canEdit ? `
        <form class="inline-form" onsubmit="addJoueur(event)">
          <input name="nom" placeholder="Nom" required />
          <input name="prenoms" placeholder="Prénoms" required />
          <select name="categorie"><option>U13</option><option>U15</option><option>U17</option><option>U19</option></select>
          <input name="poste" placeholder="Poste" required />
          <input name="ecole" placeholder="École" required />
          <input name="classe" placeholder="Classe" required />
          <input name="presence" type="number" min="0" max="100" value="90" placeholder="% Présence" />
          <input name="moyenne" type="number" step="0.1" min="0" max="20" value="12" placeholder="Moyenne /20" />
          <button class="btn-primary" type="submit">+ Ajouter joueur</button>
        </form>` : ""}
        <div class="table-wrap"><table>
          <thead><tr><th>Code</th><th>Nom</th><th>Cat.</th><th>Poste</th><th>École</th><th>Présence</th><th>Scolaire</th><th>Santé</th></tr></thead>
          <tbody>${db.joueurs.map((j) => `
            <tr>
              <td><strong>${escapeHtml(j.code)}</strong></td><td>${escapeHtml(j.nom)} ${escapeHtml(j.prenoms)}</td><td>${escapeHtml(j.categorie)}</td><td>${escapeHtml(j.poste)}</td>
              <td>${escapeHtml(j.ecole)} (${escapeHtml(j.classe)})</td>
              <td><span class="badge ${j.presence < 70 ? "badge-red" : "badge-green"}">${j.presence}%</span></td>
              <td><span class="badge ${j.moyenne < 10 ? "badge-red" : "badge-gold"}">${j.moyenne}/20 (${escapeHtml(j.tendance)})</span></td>
              <td><span class="badge ${j.statut === "Apte" ? "badge-green" : "badge-red"}">${escapeHtml(j.statut)}</span></td>
            </tr>`).join("")}</tbody>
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

  if (activeTab === "matchs") {
    const canEdit = currentUser.role !== "fondateur";
    const filteredMatchs = matchResultFilter === "ALL"
      ? db.matchs
      : db.matchs.filter((m) => m.resultat === matchResultFilter);

    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Résultats des matchs</h3></div>
        ${canEdit ? `
        <form class="inline-form" onsubmit="addMatch(event)">
          <input name="date" type="date" required />
          <select name="categorie"><option>U13</option><option>U15</option><option>U17</option><option>U19</option></select>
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
        <div class="table-wrap"><table>
          <thead><tr><th>Trimestre</th><th>Joueur</th><th>École / Classe</th><th>Moyenne</th><th>Tendance</th></tr></thead>
          <tbody>${db.scolaire.map((s) => `
            <tr>
              <td>${escapeHtml(s.trimestre)}</td><td>${escapeHtml(s.joueur)}</td><td>${escapeHtml(s.ecole)} (${escapeHtml(s.classe)})</td>
              <td><span class="badge ${s.moyenne < 10 ? "badge-red" : "badge-green"}">${s.moyenne}/20</span></td>
              <td>${escapeHtml(s.tendance)}</td>
            </tr>`).join("")}</tbody>
        </table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Objectifs de l'année</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Domaine</th><th>Objectif</th><th>Resp.</th><th>Échéance</th><th>Avancement</th></tr></thead>
          <tbody>${db.objectifs.map((o) => `
            <tr>
              <td>${escapeHtml(o.domaine)}</td><td>${escapeHtml(o.titre)}</td><td>${escapeHtml(o.responsable)}</td><td>${escapeHtml(o.echeance)}</td>
              <td><strong>${o.avancement}%</strong></td>
            </tr>`).join("")}</tbody>
        </table></div>
      </div>`;
    return;
  }

  if (activeTab === "cotisations") {
    const mine = db.cotisations.filter((c) => c.fondateur.toLowerCase().includes(currentUser.name.toLowerCase()));
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Mes cotisations (${escapeHtml(currentUser.name)})</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Mois</th><th>Promis</th><th>Versé</th><th>Reste</th></tr></thead>
        <tbody>${mine.length ? mine.map((c) => `<tr><td>${escapeHtml(c.mois)}</td><td>${Number(c.promis).toLocaleString()} F</td><td>${Number(c.verse).toLocaleString()} F</td><td>${(c.promis - c.verse).toLocaleString()} F</td></tr>`).join("") : '<tr><td colspan="4">Aucune cotisation enregistrée à ce nom.</td></tr>'}</tbody></table></div>
      </div>`;
    return;
  }

  if (activeTab === "contribuer") {
    const mine = (db.contributions || []).filter((c) => c.auteur.toLowerCase() === currentUser.name.toLowerCase());
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Donner une information au Bureau</h3></div>
        <form class="inline-form" onsubmit="addContribution(event)">
          <select name="type">
            <option>Signalement joueur</option>
            <option>Info cotisation / don</option>
            <option>Proposition / Réunion</option>
          </select>
          <input name="message" placeholder="Votre information ou observation..." required />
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
    box.innerHTML = `
      <div class="panel">
        <div class="panel-header"><h3>Registres de réunions</h3></div>
        <div class="sub-tabs">
          ${types.map((t) => `<button class="nav-btn ${t === meetingFilter ? "active" : ""}" onclick="setMeetingFilter('${t}')">${t}</button>`).join("")}
        </div>
        <div class="table-wrap"><table><thead><tr><th>Date</th><th>Objet</th><th>Présents</th><th>Décisions</th></tr></thead>
        <tbody>${rows.length ? rows.map((r) => `<tr><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.objet)}</td><td>${escapeHtml(r.presents)}</td><td>${escapeHtml(r.decisions)}</td></tr>`).join("") : '<tr><td colspan="4">Aucune réunion enregistrée.</td></tr>'}</tbody></table></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3>Documents, Lieux & Photos</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Titre</th><th>Catégorie</th><th>Lien / Détails</th></tr></thead>
        <tbody>${db.documents.map((d) => `<tr><td>${escapeHtml(d.titre)}</td><td>${escapeHtml(d.categorie)}</td><td>${d.lien.startsWith("https://") ? `<a href="${escapeHtml(d.lien)}" target="_blank" rel="noopener">Ouvrir</a>` : escapeHtml(d.lien)}</td></tr>`).join("")}</tbody></table></div>
      </div>`;
  }
}

window.setMeetingFilter = function (t) { meetingFilter = t; renderView(); };
window.setMatchFilter = function (f) { matchResultFilter = f; renderView(); };

window.updateSecurityCodes = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const currentMaster = String(f.get("currentMaster") || "").trim();
  const newMaster = String(f.get("newMaster") || "").trim();
  const newTres = String(f.get("newTres") || "").trim();
  const msg = document.getElementById("secMsg");

  if (currentMaster !== getMasterCode()) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Code Bureau actuel incorrect.";
    return;
  }
  if (!newMaster && !newTres) {
    msg.style.color = "#b91c1c";
    msg.textContent = "Saisissez au moins un nouveau code à enregistrer.";
    return;
  }
  if (!db.security) db.security = { ...DEFAULT_SECURITY };
  if (newMaster) db.security.bureauMaster = newMaster;
  if (newTres) db.security.tresorier = newTres;
  saveDB();
  e.target.reset();
  msg.style.color = "#15803d";
  msg.textContent = "Nouveaux codes enregistrés et synchronisés.";
};

window.bumpObjectif = function (idx) {
  if (currentUser.role !== "bureau") return;
  const cur = Number(db.objectifs[idx].avancement) || 0;
  db.objectifs[idx].avancement = cur >= 100 ? 0 : Math.min(100, cur + 10);
  saveDB();
  renderView();
};

window.addJoueur = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  const code = "EFAM-" + String(db.joueurs.length + 1).padStart(3, "0");
  const moy = Number(f.get("moyenne"));
  db.joueurs.push({
    code, nom: f.get("nom"), prenoms: f.get("prenoms"), categorie: f.get("categorie"),
    poste: f.get("poste"), ecole: f.get("ecole"), classe: f.get("classe"),
    presence: Number(f.get("presence")), moyenne: moy, tendance: moy >= 10 ? "Stable" : "Baisse",
    statut: "Apte", docsOk: true
  });
  saveDB(); renderView();
};

window.addMatch = function (e) {
  e.preventDefault();
  const f = new FormData(e.target);
  db.matchs.unshift({
    date: f.get("date"), categorie: f.get("categorie"), adversaire: f.get("adversaire"),
    score: f.get("score"), resultat: f.get("resultat"), statut: f.get("statut") || "Terminé"
  });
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

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

enhanceLoginPasswordUI();
syncFromCloud();
