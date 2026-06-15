// ═══════════════════════════════════════════════
//  ContactHub – Couche base de données simulée
//  Simule les requêtes SQL du projet (CRUD + JOINs)
//  + Persistance automatique via localStorage
// ═══════════════════════════════════════════════

const DB = (() => {

  const LS_KEY = "contacthub_db";

  // ── Chargement / sauvegarde localStorage ─────────────────────────────

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn("ContactHub: erreur lecture localStorage, données initiales utilisées.", e);
    }
    return null;
  }

  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ entreprises, contacts, interactions, nextId }));
    } catch (e) {
      console.warn("ContactHub: erreur sauvegarde localStorage.", e);
    }
  }

  // ── Initialisation : localStorage en priorité, sinon données initiales ─

  const stored = load();

  let entreprises  = stored ? stored.entreprises  : JSON.parse(JSON.stringify(DATA.entreprises));
  let contacts     = stored ? stored.contacts     : JSON.parse(JSON.stringify(DATA.contacts));
  let interactions = stored ? stored.interactions : JSON.parse(JSON.stringify(DATA.interactions));
  let nextId       = stored ? stored.nextId       : { ...DATA.nextId };

  // ── Réinitialisation ──────────────────────────────────────────────────

  function resetToDefaults() {
    localStorage.removeItem(LS_KEY);
    entreprises  = JSON.parse(JSON.stringify(DATA.entreprises));
    contacts     = JSON.parse(JSON.stringify(DATA.contacts));
    interactions = JSON.parse(JSON.stringify(DATA.interactions));
    nextId       = { ...DATA.nextId };
  }

  // ── ENTREPRISES ──────────────────────────────────────────────────────

  function getAllEntreprises() {
    // SELECT e.*, COUNT(c.id) AS nb_contacts FROM entreprises e LEFT JOIN contacts c ON e.id = c.entreprise_id GROUP BY e.id
    return entreprises.map(e => ({
      ...e,
      nb_contacts: contacts.filter(c => c.entreprise_id === e.id).length
    }));
  }

  function getEntrepriseById(id) {
    return entreprises.find(e => e.id === id) || null;
  }

  function insertEntreprise(data) {
    const record = { ...data, id: nextId.entreprise++ };
    entreprises.push(record);
    save();
    return record;
  }

  function updateEntreprise(id, data) {
    const idx = entreprises.findIndex(e => e.id === id);
    if (idx === -1) return null;
    entreprises[idx] = { ...entreprises[idx], ...data };
    save();
    return entreprises[idx];
  }

  function deleteEntreprise(id) {
    // ON DELETE SET NULL sur contacts.entreprise_id
    contacts = contacts.map(c => c.entreprise_id === id ? { ...c, entreprise_id: null } : c);
    const before = entreprises.length;
    entreprises = entreprises.filter(e => e.id !== id);
    save();
    return entreprises.length < before;
  }

  // ── CONTACTS ─────────────────────────────────────────────────────────

  function getAllContacts(search = "") {
    // SELECT c.*, e.nom AS entreprise_nom FROM contacts c LEFT JOIN entreprises e ON c.entreprise_id = e.id
    const q = search.toLowerCase();
    return contacts
      .map(c => ({
        ...c,
        entreprise_nom: getEntrepriseById(c.entreprise_id)?.nom || "—",
        nb_interactions: interactions.filter(i => i.contact_id === c.id).length
      }))
      .filter(c =>
        !q ||
        c.nom.toLowerCase().includes(q) ||
        c.prenom.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.poste.toLowerCase().includes(q) ||
        c.entreprise_nom.toLowerCase().includes(q)
      )
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }

  function getContactById(id) {
    const c = contacts.find(c => c.id === id);
    if (!c) return null;
    return { ...c, entreprise_nom: getEntrepriseById(c.entreprise_id)?.nom || "—" };
  }

  function getContactsByEntreprise(entreprise_id) {
    return contacts.filter(c => c.entreprise_id === entreprise_id);
  }

  function insertContact(data) {
    const record = { ...data, id: nextId.contact++, date_creation: new Date().toISOString().split("T")[0] };
    contacts.push(record);
    save();
    return record;
  }

  function updateContact(id, data) {
    const idx = contacts.findIndex(c => c.id === id);
    if (idx === -1) return null;
    contacts[idx] = { ...contacts[idx], ...data };
    save();
    return contacts[idx];
  }

  function deleteContact(id) {
    // ON DELETE CASCADE sur interactions
    interactions = interactions.filter(i => i.contact_id !== id);
    const before = contacts.length;
    contacts = contacts.filter(c => c.id !== id);
    save();
    return contacts.length < before;
  }

  // ── INTERACTIONS ─────────────────────────────────────────────────────

  function getInteractionsByContact(contact_id) {
    // SELECT i.*, c.nom, c.prenom FROM interactions i JOIN contacts c ON i.contact_id = c.id WHERE i.contact_id = ?
    return interactions
      .filter(i => i.contact_id === contact_id)
      .sort((a, b) => new Date(b.date_interaction) - new Date(a.date_interaction));
  }

  function getAllInteractions() {
    // SELECT i.*, c.nom, c.prenom, e.nom AS entreprise FROM interactions i JOIN contacts c ON ... JOIN entreprises e ON ...
    return interactions
      .map(i => {
        const c = getContactById(i.contact_id);
        return {
          ...i,
          contact_nom:    c ? `${c.prenom} ${c.nom}` : "—",
          entreprise_nom: c?.entreprise_nom || "—"
        };
      })
      .sort((a, b) => new Date(b.date_interaction) - new Date(a.date_interaction));
  }

  function getRappels() {
    return getAllInteractions().filter(i => i.rappel);
  }

  function insertInteraction(data) {
    const record = { ...data, id: nextId.interaction++ };
    interactions.push(record);
    save();
    return record;
  }

  function updateInteraction(id, data) {
    const idx = interactions.findIndex(i => i.id === id);
    if (idx === -1) return null;
    interactions[idx] = { ...interactions[idx], ...data };
    save();
    return interactions[idx];
  }

  function deleteInteraction(id) {
    const before = interactions.length;
    interactions = interactions.filter(i => i.id !== id);
    save();
    return interactions.length < before;
  }

  // ── STATS (Dashboard) ────────────────────────────────────────────────

  function getStats() {
    const typeCount = {};
    interactions.forEach(i => { typeCount[i.type_interaction] = (typeCount[i.type_interaction] || 0) + 1; });

    const secteurCount = {};
    contacts.forEach(c => {
      const e = getEntrepriseById(c.entreprise_id);
      if (e) secteurCount[e.secteur] = (secteurCount[e.secteur] || 0) + 1;
    });

    return {
      nb_entreprises:  entreprises.length,
      nb_contacts:     contacts.length,
      nb_interactions: interactions.length,
      nb_rappels:      interactions.filter(i => i.rappel).length,
      par_type:        typeCount,
      par_secteur:     secteurCount,
      recentes:        getAllInteractions().slice(0, 5)
    };
  }

  // ── Export public ─────────────────────────────────────────────────────
  return {
    entreprises:  { getAll: getAllEntreprises, getById: getEntrepriseById, insert: insertEntreprise, update: updateEntreprise, delete: deleteEntreprise },
    contacts:     { getAll: getAllContacts, getById: getContactById, getByEntreprise: getContactsByEntreprise, insert: insertContact, update: updateContact, delete: deleteContact },
    interactions: { getByContact: getInteractionsByContact, getAll: getAllInteractions, getRappels, insert: insertInteraction, update: updateInteraction, delete: deleteInteraction },
    stats:        getStats,
    reset:        resetToDefaults
  };
})();
