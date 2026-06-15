/* ═══════════════════════════════════════════════════════════
   ContactHub – Logique principale (SPA vanilla JS)
   ═══════════════════════════════════════════════════════════ */

/* ── Utilitaires ─────────────────────────────────────────── */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

const AVATAR_COLORS = ["#534AB7","#0F6E56","#D85A30","#D4537E","#185FA5","#639922","#BA7517","#993556"];
function getAvatarColor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = str.charCodeAt(i) + ((h << 5) - h);
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}
function initials(prenom = "", nom = "") { return (prenom[0] || "") + (nom[0] || ""); }
function avatarEl(prenom, nom, size = "md") {
  const c = getAvatarColor(prenom + nom);
  return `<div class="avatar avatar-${size}" style="background:${c}">${initials(prenom, nom).toUpperCase()}</div>`;
}

function formatDate(str) {
  if (!str) return "—";
  return new Date(str).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}
function formatDateTime(str) {
  if (!str) return "—";
  const d = new Date(str);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) + " · " +
         d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

const TYPE_LABELS = { appel: "📞 Appel", email: "✉️ Email", rdv: "📅 RDV", autre: "💬 Autre" };
function typeBadge(type) {
  return `<span class="badge badge-${type}">${TYPE_LABELS[type] || type}</span>`;
}

function showToast(msg, type = "default") {
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = msg;
  $("#toast-container").appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

/* ── État global de l'app ─────────────────────────────────── */
const App = {
  page: "dashboard",
  search: "",
  filterType: "all",
  selectedContactId: null,
  selectedEntrepriseId: null,
};

/* ── Navigation ───────────────────────────────────────────── */
function navigate(page) {
  App.page = page;
  App.search = "";
  App.selectedContactId = null;
  App.selectedEntrepriseId = null;
  App.filterType = "all";
  $(".search-input").value = "";
  $$(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.page === page));
  renderPage();
}

/* ════════════════════════════════════════════════════════════
   RENDER PRINCIPAL
   ════════════════════════════════════════════════════════════ */
function renderPage() {
  const main = $("#page-content");
  updateTopbar();
  switch (App.page) {
    case "dashboard":    main.innerHTML = renderDashboard();    bindDashboard();    break;
    case "contacts":     main.innerHTML = renderContacts();     bindContacts();     break;
    case "entreprises":  main.innerHTML = renderEntreprises();  bindEntreprises();  break;
    case "interactions": main.innerHTML = renderInteractions(); bindInteractions(); break;
  }
}

function updateTopbar() {
  const titles = {
    dashboard:    "Tableau de bord",
    contacts:     "Contacts",
    entreprises:  "Entreprises",
    interactions: "Interactions"
  };
  const counts = {
    contacts:     DB.contacts.getAll().length,
    entreprises:  DB.entreprises.getAll().length,
    interactions: DB.interactions.getAll().length,
  };
  $(".topbar-title").innerHTML = titles[App.page] +
    (counts[App.page] !== undefined ? `<small>${counts[App.page]} entrées</small>` : "");
  const badge = $(".nav-item[data-page='contacts'] .nav-badge");
  if (badge) badge.textContent = DB.contacts.getAll().length;
}

/* ════════════════════════════════════════════════════════════
   PAGE : DASHBOARD
   ════════════════════════════════════════════════════════════ */
function renderDashboard() {
  const stats = DB.stats();
  const total = stats.nb_interactions || 1;

  const metricCards = [
    { cls: "purple", icon: "🏢", val: stats.nb_entreprises,  label: "Entreprises" },
    { cls: "green",  icon: "👤", val: stats.nb_contacts,     label: "Contacts" },
    { cls: "blue",   icon: "📋", val: stats.nb_interactions, label: "Interactions" },
    { cls: "amber",  icon: "🔔", val: stats.nb_rappels,      label: "Rappels actifs" },
  ].map(m => `
    <div class="metric-card ${m.cls}">
      <div class="metric-icon">${m.icon}</div>
      <div class="metric-value">${m.val}</div>
      <div class="metric-label">${m.label}</div>
    </div>`).join("");

  const recentHTML = stats.recentes.length
    ? stats.recentes.map(i => {
        const c = DB.contacts.getById(i.contact_id);
        if (!c) return "";
        return `
          <div class="recent-item">
            ${avatarEl(c.prenom, c.nom, "sm")}
            <div style="min-width:0;flex:1">
              <div class="contact-name">${c.prenom} ${c.nom}
                ${typeBadge(i.type_interaction)}
              </div>
              <div class="interaction-note">${i.notes}</div>
              <div class="interaction-date">${formatDateTime(i.date_interaction)} — ${c.entreprise_nom}</div>
            </div>
          </div>`;
      }).join("")
    : `<div class="empty-state"><p>Aucune interaction enregistrée.</p></div>`;

  const typeOrder = ["appel", "email", "rdv", "autre"];
  const barHTML = typeOrder.map(t => {
    const count = stats.par_type[t] || 0;
    const pct   = Math.round((count / total) * 100);
    return `
      <div class="stat-bar-row">
        <div class="stat-bar-label">${TYPE_LABELS[t]}</div>
        <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%"></div></div>
        <div class="stat-bar-count">${count}</div>
      </div>`;
  }).join("");

  const rappels = DB.interactions.getRappels().slice(0, 5);
  const rappelHTML = rappels.length
    ? rappels.map(i => {
        const c = DB.contacts.getById(i.contact_id);
        if (!c) return "";
        return `
          <div class="rappel-item">
            ${avatarEl(c.prenom, c.nom, "sm")}
            <div style="min-width:0">
              <div style="font-weight:500;font-size:13px">${c.prenom} ${c.nom}</div>
              <div style="font-size:12px;color:var(--clr-text-2);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px">${i.notes}</div>
            </div>
            <span class="badge badge-rappel" style="margin-left:auto;flex-shrink:0">🔔</span>
          </div>`;
      }).join("")
    : `<div class="empty-state" style="padding:24px 0"><p>Aucun rappel actif.</p></div>`;

  return `
    <div class="metric-grid">${metricCards}</div>

    <div class="dashboard-grid">
      <div class="card">
        <div class="card-header">
          <h2>Activité récente</h2>
          <button class="btn btn-sm btn-ghost" onclick="navigate('interactions')">Voir tout →</button>
        </div>
        <div class="card-body" style="padding-top:4px;padding-bottom:4px">
          <div class="recent-list">${recentHTML}</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card">
          <div class="card-header"><h2>Interactions par type</h2></div>
          <div class="card-body"><div class="stat-bars">${barHTML}</div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <h2>🔔 Rappels</h2>
            <span class="badge badge-rappel">${rappels.length}</span>
          </div>
          <div class="card-body" style="padding-top:4px;padding-bottom:4px">
            ${rappelHTML}
          </div>
        </div>
      </div>
    </div>`;
}
function bindDashboard() {}

/* ════════════════════════════════════════════════════════════
   PAGE : CONTACTS
   ════════════════════════════════════════════════════════════ */
function renderContacts() {
  const list = DB.contacts.getAll(App.search);

  const rows = list.length
    ? list.map(c => `
      <tr data-id="${c.id}">
        <td>
          <div class="contact-info-block">
            ${avatarEl(c.prenom, c.nom)}
            <div>
              <div style="font-weight:500">${c.prenom} ${c.nom}</div>
              <div class="contact-meta">${c.email}</div>
            </div>
          </div>
        </td>
        <td>${c.poste || "—"}</td>
        <td><span class="badge badge-primary">${c.entreprise_nom}</span></td>
        <td>${c.telephone || "—"}</td>
        <td>${c.nb_interactions} interaction${c.nb_interactions !== 1 ? "s" : ""}</td>
        <td>${formatDate(c.date_creation)}</td>
        <td>
          <div class="actions">
            <button class="btn btn-sm btn-ghost" onclick="openEditContact(event,${c.id})">✏️</button>
            <button class="btn btn-sm btn-ghost btn-danger" onclick="openDeleteContact(event,${c.id})">🗑️</button>
          </div>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">👤</div><p>Aucun contact trouvé.</p></div></td></tr>`;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <div class="filter-bar" style="margin-bottom:0"></div>
      <button class="btn btn-primary" onclick="openAddContact()">+ Nouveau contact</button>
    </div>
    <div class="card">
      <div style="overflow-x:auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Contact</th><th>Poste</th><th>Entreprise</th>
              <th>Téléphone</th><th>Interactions</th><th>Créé le</th><th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
    <div id="detail-panel-container"></div>`;
}

function bindContacts() {
  $$(".data-table tbody tr[data-id]").forEach(tr => {
    tr.addEventListener("click", e => {
      if (e.target.closest(".actions")) return;
      App.selectedContactId = +tr.dataset.id;
      renderDetailPanel();
    });
  });
  if (App.selectedContactId) renderDetailPanel();
}

/* ── Panneau latéral contact ──────────────────────────────── */
function renderDetailPanel() {
  const c = DB.contacts.getById(App.selectedContactId);
  if (!c) return;
  const its = DB.interactions.getByContact(c.id);

  const interactionCards = its.length
    ? its.map(i => `
      <div class="interaction-card">
        <div class="ic-header">
          ${typeBadge(i.type_interaction)}
          ${i.rappel ? '<span class="badge badge-rappel">🔔 rappel</span>' : ""}
          <div class="actions" style="opacity:1;margin-left:auto">
            <button class="btn btn-icon btn-sm btn-ghost" onclick="openEditInteraction(${i.id},${c.id})">✏️</button>
            <button class="btn btn-icon btn-sm btn-ghost btn-danger" onclick="deleteInteractionNow(${i.id})">🗑️</button>
          </div>
        </div>
        <div class="ic-note">${i.notes || "—"}</div>
        <div class="ic-footer"><span class="ic-date">🕒 ${formatDateTime(i.date_interaction)}</span></div>
      </div>`).join("")
    : `<div class="empty-state" style="padding:16px 0"><p>Aucune interaction enregistrée.</p></div>`;

  const html = `
    <div class="detail-panel" id="detail-panel">
      <div class="detail-panel-header">
        ${avatarEl(c.prenom, c.nom, "lg")}
        <div class="info" style="flex:1;min-width:0">
          <h2>${c.prenom} ${c.nom}</h2>
          <p>${c.poste || "—"} · ${c.entreprise_nom}</p>
        </div>
        <button class="modal-close" onclick="closeDetailPanel()">×</button>
      </div>
      <div class="detail-panel-body">
        <div>
          <div class="section-title">Coordonnées</div>
          <div class="info-list">
            <div class="info-row"><span class="key">Email</span><span class="value"><a href="mailto:${c.email}" style="color:var(--clr-primary)">${c.email}</a></span></div>
            <div class="info-row"><span class="key">Téléphone</span><span class="value">${c.telephone || "—"}</span></div>
            <div class="info-row"><span class="key">Entreprise</span><span class="value">${c.entreprise_nom}</span></div>
            <div class="info-row"><span class="key">Créé le</span><span class="value">${formatDate(c.date_creation)}</span></div>
          </div>
        </div>
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <div class="section-title" style="margin-bottom:0">Interactions (${its.length})</div>
            <button class="btn btn-sm btn-primary" onclick="openAddInteraction(${c.id})">+ Ajouter</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">${interactionCards}</div>
        </div>
      </div>
    </div>`;

  const container = $("#detail-panel-container");
  if (container) container.innerHTML = html;
}

function closeDetailPanel() {
  App.selectedContactId = null;
  const p = $("#detail-panel");
  if (p) p.remove();
}

function deleteInteractionNow(id) {
  DB.interactions.delete(id);
  showToast("Interaction supprimée.", "success");
  renderDetailPanel();
}

/* ════════════════════════════════════════════════════════════
   PAGE : ENTREPRISES
   ════════════════════════════════════════════════════════════ */
function renderEntreprises() {
  const q = App.search.toLowerCase();
  const list = DB.entreprises.getAll().filter(e =>
    !q || e.nom.toLowerCase().includes(q) || e.secteur.toLowerCase().includes(q)
  );

  const rows = list.length
    ? list.map(e => `
      <tr data-id="${e.id}">
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            <div class="avatar" style="background:${getAvatarColor(e.nom)};width:34px;height:34px;font-size:12px">${e.nom.substring(0,2).toUpperCase()}</div>
            <div>
              <div style="font-weight:500">${e.nom}</div>
              <div class="contact-meta">${e.adresse || "—"}</div>
            </div>
          </div>
        </td>
        <td><span class="badge badge-primary">${e.secteur || "—"}</span></td>
        <td>${e.telephone_standard || "—"}</td>
        <td>${e.nb_contacts} contact${e.nb_contacts !== 1 ? "s" : ""}</td>
        <td>
          <div class="actions">
            <button class="btn btn-sm btn-ghost" onclick="openEditEntreprise(event,${e.id})">✏️</button>
            <button class="btn btn-sm btn-ghost btn-danger" onclick="openDeleteEntreprise(event,${e.id})">🗑️</button>
          </div>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="5"><div class="empty-state"><div class="empty-icon">🏢</div><p>Aucune entreprise trouvée.</p></div></td></tr>`;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <div></div>
      <button class="btn btn-primary" onclick="openAddEntreprise()">+ Nouvelle entreprise</button>
    </div>
    <div class="card">
      <div style="overflow-x:auto">
        <table class="data-table">
          <thead>
            <tr><th>Entreprise</th><th>Secteur</th><th>Téléphone</th><th>Contacts</th><th></th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
    <div id="detail-panel-container"></div>`;
}

function bindEntreprises() {
  $$(".data-table tbody tr[data-id]").forEach(tr => {
    tr.addEventListener("click", e => {
      if (e.target.closest(".actions")) return;
      App.selectedEntrepriseId = +tr.dataset.id;
      renderEntreprisePanel();
    });
  });
  if (App.selectedEntrepriseId) renderEntreprisePanel();
}

function renderEntreprisePanel() {
  const e = DB.entreprises.getById(App.selectedEntrepriseId);
  if (!e) return;
  const contacts = DB.contacts.getByEntreprise(e.id);

  const contactList = contacts.length
    ? contacts.map(c => `
      <div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:0.5px solid var(--clr-border)">
        ${avatarEl(c.prenom, c.nom, "sm")}
        <div>
          <div style="font-weight:500;font-size:13px">${c.prenom} ${c.nom}</div>
          <div style="font-size:12px;color:var(--clr-text-3)">${c.poste || "—"}</div>
        </div>
        <button class="btn btn-sm btn-ghost" style="margin-left:auto" onclick="openAddInteractionForContact(${c.id})">+ Interaction</button>
      </div>`).join("")
    : `<div class="empty-state" style="padding:16px 0"><p>Aucun contact lié.</p></div>`;

  const html = `
    <div class="detail-panel" id="detail-panel">
      <div class="detail-panel-header">
        <div class="avatar avatar-lg" style="background:${getAvatarColor(e.nom)};font-size:18px">${e.nom.substring(0,2).toUpperCase()}</div>
        <div class="info" style="flex:1">
          <h2>${e.nom}</h2>
          <p>${e.secteur || "—"}</p>
        </div>
        <button class="modal-close" onclick="closeDetailPanel()">×</button>
      </div>
      <div class="detail-panel-body">
        <div>
          <div class="section-title">Informations</div>
          <div class="info-list">
            <div class="info-row"><span class="key">Secteur</span><span class="value">${e.secteur || "—"}</span></div>
            <div class="info-row"><span class="key">Adresse</span><span class="value">${e.adresse || "—"}</span></div>
            <div class="info-row"><span class="key">Standard</span><span class="value">${e.telephone_standard || "—"}</span></div>
          </div>
        </div>
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
            <div class="section-title" style="margin-bottom:0">Contacts (${contacts.length})</div>
            <button class="btn btn-sm btn-primary" onclick="openAddContactForEntreprise(${e.id})">+ Contact</button>
          </div>
          ${contactList}
        </div>
      </div>
    </div>`;

  const container = $("#detail-panel-container");
  if (container) container.innerHTML = html;
}

/* ════════════════════════════════════════════════════════════
   PAGE : INTERACTIONS
   ════════════════════════════════════════════════════════════ */
function renderInteractions() {
  const types = ["all", "appel", "email", "rdv", "autre"];
  const chipLabels = { all: "Tous", appel: "📞 Appel", email: "✉️ Email", rdv: "📅 RDV", autre: "💬 Autre" };

  const chips = types.map(t => `
    <button class="filter-chip ${App.filterType === t ? "active" : ""}" onclick="setFilterType('${t}')">${chipLabels[t]}</button>
  `).join("");

  let list = DB.interactions.getAll();
  if (App.filterType !== "all") list = list.filter(i => i.type_interaction === App.filterType);
  if (App.search) {
    const q = App.search.toLowerCase();
    list = list.filter(i =>
      i.contact_nom.toLowerCase().includes(q) ||
      i.notes.toLowerCase().includes(q) ||
      i.entreprise_nom.toLowerCase().includes(q)
    );
  }

  const rows = list.length
    ? list.map(i => {
        const c = DB.contacts.getById(i.contact_id);
        return `
          <tr>
            <td>${typeBadge(i.type_interaction)}</td>
            <td>
              <div style="display:flex;align-items:center;gap:8px">
                ${c ? avatarEl(c.prenom, c.nom, "sm") : ""}
                <div>
                  <div style="font-weight:500">${i.contact_nom}</div>
                  <div class="contact-meta">${i.entreprise_nom}</div>
                </div>
              </div>
            </td>
            <td style="max-width:300px">
              <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--clr-text-2)">${i.notes || "—"}</div>
            </td>
            <td>${i.rappel ? '<span class="badge badge-rappel">🔔 rappel</span>' : "—"}</td>
            <td style="color:var(--clr-text-3);font-size:12.5px">${formatDateTime(i.date_interaction)}</td>
            <td>
              <div class="actions">
                <button class="btn btn-sm btn-ghost" onclick="openEditInteraction(${i.id},${i.contact_id})">✏️</button>
                <button class="btn btn-sm btn-ghost btn-danger" onclick="confirmDeleteInteraction(${i.id})">🗑️</button>
              </div>
            </td>
          </tr>`;
      }).join("")
    : `<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">📋</div><p>Aucune interaction trouvée.</p></div></td></tr>`;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px">
      <div class="filter-bar" style="margin-bottom:0">${chips}</div>
      <button class="btn btn-primary" onclick="openAddInteractionGlobal()">+ Nouvelle interaction</button>
    </div>
    <div class="card">
      <div style="overflow-x:auto">
        <table class="data-table">
          <thead>
            <tr><th>Type</th><th>Contact</th><th>Notes</th><th>Rappel</th><th>Date</th><th></th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function bindInteractions() {}
function setFilterType(t) { App.filterType = t; renderPage(); }

function confirmDeleteInteraction(id) {
  openModal("Supprimer l'interaction", `
    <div class="confirm-box">
      <p>Confirmer la suppression de cette interaction ? Cette action est irréversible.</p>
      <div class="form-actions">
        <button class="btn" onclick="closeModal()">Annuler</button>
        <button class="btn btn-danger" onclick="deleteInteractionConfirmed(${id})">Supprimer</button>
      </div>
    </div>`);
}
function deleteInteractionConfirmed(id) {
  DB.interactions.delete(id);
  closeModal();
  showToast("Interaction supprimée.", "success");
  renderPage();
}

/* ════════════════════════════════════════════════════════════
   MODALS : ENTREPRISES
   ════════════════════════════════════════════════════════════ */
function openAddEntreprise() {
  openModal("Nouvelle entreprise", buildEntrepriseForm(null));
}
function openEditEntreprise(e, id) {
  e.stopPropagation();
  const ent = DB.entreprises.getById(id);
  openModal("Modifier l'entreprise", buildEntrepriseForm(ent));
}
function buildEntrepriseForm(ent) {
  const v = ent || {};
  return `
    <form onsubmit="submitEntreprise(event,${ent?.id || "null"})">
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Raison sociale *</label>
          <input class="form-control" name="nom" value="${v.nom || ""}" required placeholder="ex : Acme Corp">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Secteur</label>
            <input class="form-control" name="secteur" value="${v.secteur || ""}" placeholder="IT, Finance…">
          </div>
          <div class="form-group">
            <label class="form-label">Téléphone standard</label>
            <input class="form-control" name="telephone_standard" value="${v.telephone_standard || ""}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Adresse</label>
          <input class="form-control" name="adresse" value="${v.adresse || ""}">
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">💾 Enregistrer</button>
      </div>
    </form>`;
}
function submitEntreprise(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd.entries());
  if (id) DB.entreprises.update(id, data); else DB.entreprises.insert(data);
  closeModal();
  showToast(id ? "Entreprise modifiée." : "Entreprise créée.", "success");
  renderPage();
}
function openDeleteEntreprise(e, id) {
  e.stopPropagation();
  const ent = DB.entreprises.getById(id);
  openModal("Supprimer l'entreprise", `
    <div class="confirm-box">
      <p>Supprimer <strong>${ent?.nom}</strong> ? Les contacts liés perdront leur association.</p>
      <div class="form-actions">
        <button class="btn" onclick="closeModal()">Annuler</button>
        <button class="btn btn-danger" onclick="deleteEntrepriseConfirmed(${id})">Supprimer</button>
      </div>
    </div>`);
}
function deleteEntrepriseConfirmed(id) {
  DB.entreprises.delete(id);
  closeModal();
  App.selectedEntrepriseId = null;
  showToast("Entreprise supprimée.", "success");
  renderPage();
}

/* ════════════════════════════════════════════════════════════
   MODALS : CONTACTS
   ════════════════════════════════════════════════════════════ */
function openAddContact()               { openModal("Nouveau contact", buildContactForm(null, null)); }
function openAddContactForEntreprise(eid) { openModal("Nouveau contact", buildContactForm(null, eid)); }
function openEditContact(e, id)         { e.stopPropagation(); openModal("Modifier le contact", buildContactForm(DB.contacts.getById(id), null)); }

function buildContactForm(contact, defaultEid) {
  const v = contact || {};
  const entrepriseOptions = DB.entreprises.getAll().map(e =>
    `<option value="${e.id}" ${(contact?.entreprise_id || defaultEid) == e.id ? "selected" : ""}>${e.nom}</option>`
  ).join("");
  return `
    <form onsubmit="submitContact(event,${contact?.id || "null"})">
      <div class="modal-body">
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Prénom *</label>
            <input class="form-control" name="prenom" value="${v.prenom || ""}" required>
          </div>
          <div class="form-group">
            <label class="form-label">Nom *</label>
            <input class="form-control" name="nom" value="${v.nom || ""}" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Email *</label>
          <input class="form-control" type="email" name="email" value="${v.email || ""}" required>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Téléphone</label>
            <input class="form-control" name="telephone" value="${v.telephone || ""}">
          </div>
          <div class="form-group">
            <label class="form-label">Poste / Fonction</label>
            <input class="form-control" name="poste" value="${v.poste || ""}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Entreprise</label>
          <select class="form-control" name="entreprise_id">
            <option value="">— Aucune —</option>
            ${entrepriseOptions}
          </select>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">💾 Enregistrer</button>
      </div>
    </form>`;
}
function submitContact(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = Object.fromEntries(fd.entries());
  data.entreprise_id = data.entreprise_id ? +data.entreprise_id : null;
  if (id) DB.contacts.update(id, data); else DB.contacts.insert(data);
  closeModal();
  showToast(id ? "Contact modifié." : "Contact créé.", "success");
  renderPage();
  if (App.selectedContactId) renderDetailPanel();
}
function openDeleteContact(e, id) {
  e.stopPropagation();
  const c = DB.contacts.getById(id);
  openModal("Supprimer le contact", `
    <div class="confirm-box">
      <p>Supprimer <strong>${c?.prenom} ${c?.nom}</strong> et toutes ses interactions ?</p>
      <div class="form-actions">
        <button class="btn" onclick="closeModal()">Annuler</button>
        <button class="btn btn-danger" onclick="deleteContactConfirmed(${id})">Supprimer</button>
      </div>
    </div>`);
}
function deleteContactConfirmed(id) {
  DB.contacts.delete(id);
  closeModal();
  App.selectedContactId = null;
  showToast("Contact supprimé.", "success");
  renderPage();
}

/* ════════════════════════════════════════════════════════════
   MODALS : INTERACTIONS
   ════════════════════════════════════════════════════════════ */
function openAddInteraction(contactId)      { openModal("Nouvelle interaction", buildInteractionForm(null, contactId)); }
function openAddInteractionGlobal()          { openModal("Nouvelle interaction", buildInteractionForm(null, null)); }
function openAddInteractionForContact(cid)   { openModal("Nouvelle interaction", buildInteractionForm(null, cid)); }
function openEditInteraction(id, contactId)  { openModal("Modifier l'interaction", buildInteractionForm(DB.interactions.getAll().find(i => i.id === id), contactId)); }

function buildInteractionForm(inter, defaultCid) {
  const v = inter || {};
  const now = new Date().toISOString().slice(0, 16);
  const contactOptions = DB.contacts.getAll().map(c =>
    `<option value="${c.id}" ${(inter?.contact_id || defaultCid) == c.id ? "selected" : ""}>${c.prenom} ${c.nom}</option>`
  ).join("");
  return `
    <form onsubmit="submitInteraction(event,${inter?.id || "null"})">
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">Contact *</label>
          <select class="form-control" name="contact_id" required>
            <option value="">— Sélectionner —</option>
            ${contactOptions}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Type *</label>
            <select class="form-control" name="type_interaction" required>
              <option value="appel"  ${v.type_interaction === "appel"  ? "selected" : ""}>📞 Appel</option>
              <option value="email"  ${v.type_interaction === "email"  ? "selected" : ""}>✉️ Email</option>
              <option value="rdv"    ${v.type_interaction === "rdv"    ? "selected" : ""}>📅 RDV</option>
              <option value="autre"  ${v.type_interaction === "autre"  ? "selected" : ""}>💬 Autre</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Date et heure *</label>
            <input class="form-control" type="datetime-local" name="date_interaction" value="${v.date_interaction || now}" required>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes</label>
          <textarea class="form-control" name="notes" rows="3" placeholder="Résumé de l'échange…">${v.notes || ""}</textarea>
        </div>
        <div class="form-group" style="flex-direction:row;align-items:center;gap:10px">
          <input type="checkbox" id="rappel-cb" name="rappel" ${v.rappel ? "checked" : ""} style="width:16px;height:16px;accent-color:var(--clr-primary)">
          <label for="rappel-cb" class="form-label" style="margin-bottom:0;text-transform:none;font-size:13.5px;font-weight:400;cursor:pointer">🔔 Définir un rappel pour cette interaction</label>
        </div>
      </div>
      <div class="form-actions">
        <button type="button" class="btn" onclick="closeModal()">Annuler</button>
        <button type="submit" class="btn btn-primary">💾 Enregistrer</button>
      </div>
    </form>`;
}
function submitInteraction(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const data = {
    contact_id:       +fd.get("contact_id"),
    type_interaction: fd.get("type_interaction"),
    date_interaction: fd.get("date_interaction"),
    notes:            fd.get("notes") || "",
    rappel:           !!fd.get("rappel"),
  };
  if (!data.contact_id) return;
  if (id) DB.interactions.update(id, data); else DB.interactions.insert(data);
  closeModal();
  showToast(id ? "Interaction modifiée." : "Interaction ajoutée.", "success");
  renderPage();
  if (App.selectedContactId) renderDetailPanel();
}

/* ════════════════════════════════════════════════════════════
   SYSTÈME MODAL GÉNÉRIQUE
   ════════════════════════════════════════════════════════════ */
function openModal(title, bodyHTML) {
  let overlay = $("#modal-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "modal-overlay";
    overlay.className = "modal-overlay";
    overlay.addEventListener("click", e => { if (e.target === overlay) closeModal(); });
    document.body.appendChild(overlay);
  }
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h2>${title}</h2>
        <button class="modal-close" onclick="closeModal()">×</button>
      </div>
      ${bodyHTML}
    </div>`;
  overlay.style.display = "flex";
}
function closeModal() {
  const o = $("#modal-overlay");
  if (o) o.style.display = "none";
}

/* ════════════════════════════════════════════════════════════
   INIT
   ════════════════════════════════════════════════════════════ */

function confirmReset() {
  openModal("Réinitialiser les données", `
    <div class="confirm-box">
      <p>Cette action efface toutes vos données sauvegardées et restaure les données de démonstration initiales.</p>
      <div class="form-actions">
        <button class="btn" onclick="closeModal()">Annuler</button>
        <button class="btn btn-danger" onclick="resetConfirmed()">🔄 Réinitialiser</button>
      </div>
    </div>`);
}
function resetConfirmed() {
  DB.reset();
  closeModal();
  App.page = "dashboard";
  App.selectedContactId = null;
  App.selectedEntrepriseId = null;
  App.search = "";
  App.filterType = "all";
  $(".search-input").value = "";
  $$(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.page === "dashboard"));
  showToast("Données réinitialisées.", "success");
  renderPage();
}
document.addEventListener("DOMContentLoaded", () => {
  // Boutons de navigation
  $$(".nav-item[data-page]").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.page));
  });

  // Barre de recherche
  $(".search-input").addEventListener("input", e => {
    App.search = e.target.value;
    renderPage();
  });

  // Rendu initial
  navigate("dashboard");
});
