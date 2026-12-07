// ══════════════════════════════════════════
// SUPABASE — AUTH + FOYER
// ══════════════════════════════════════════
const SUPABASE_URL = 'https://faitzsbutkqmygedvedb.supabase.co'; // ⚠️ à remplacer
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaXR6c2J1dGtxbXlnZWR2ZWRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2Mjk5MDIsImV4cCI6MjA5OTIwNTkwMn0.37tagI_kyY6gEa_S9116-9SeWudKy3bWg6DaAdQvQM4';                // ⚠️ à remplacer
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentHouseholdId = null;

// Écoute les événements de récupération de mot de passe : quand quelqu'un
// clique sur le lien reçu par email (première connexion ou mot de passe
// oublié), Supabase crée une session spéciale et déclenche cet événement —
// on bascule alors sur l'écran de définition du nouveau mot de passe.
sb.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') showSetPasswordScreen();
});

// Affiche l'écran de connexion (email + mot de passe)
function showLoginScreen() {
  document.body.innerHTML = `
    <div style="max-width:340px;margin:80px auto;padding:24px;background:#161b22;border-radius:14px;border:1px solid #30363d;font-family:-apple-system,sans-serif;color:#e6edf3">
      <h2 style="margin-bottom:14px">🔐 Connexion</h2>
      <input id="login-email" type="email" placeholder="ton@email.com" autocomplete="username"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">
      <input id="login-password" type="password" placeholder="Mot de passe" autocomplete="current-password"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">
      <input id="login-household-code" type="text" placeholder="Code foyer (optionnel — pour rejoindre un nouveau foyer)"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#8b949e;font-size:.78rem;margin-bottom:10px;box-sizing:border-box">
      <button onclick="loginWithPassword()" style="width:100%;padding:12px;border-radius:8px;border:none;background:#4f8ef7;color:#fff;font-weight:700;cursor:pointer">Se connecter</button>
      <p style="text-align:center;margin-top:12px">
        <a href="#" onclick="requestPasswordReset();return false;" style="font-size:.72rem;color:#8b949e;text-decoration:underline">Première connexion, ou mot de passe oublié ?</a>
      </p>
      <p id="login-status" style="font-size:.75rem;margin-top:6px;color:#f77a6a;text-align:center"></p>
    </div>`;
}

async function loginWithPassword() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const code = document.getElementById('login-household-code').value.trim();
  const status = document.getElementById('login-status');
  if (!email || !password) { status.textContent = '❌ Renseigne ton email et ton mot de passe.'; return; }

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { status.textContent = '❌ Email ou mot de passe incorrect.'; return; }

  if (code) {
    // Rejoint le foyer indiqué (best-effort : si déjà membre ou code invalide, on ignore silencieusement et on continue)
    const { data: household } = await sb.from('households').select('id').eq('id', code).single();
    if (household) {
      await sb.from('household_members').insert({ household_id: household.id, user_id: data.user.id });
      setStoredActiveHouseholdId(household.id);
    } else {
      status.textContent = '⚠️ Connecté, mais code foyer introuvable — vérifie-le dans le menu 🏠 une fois dans l\'app.';
    }
  }
  location.reload();
}

async function requestPasswordReset() {
  const email = document.getElementById('login-email').value.trim();
  const status = document.getElementById('login-status');
  if (!email) { status.textContent = '❌ Renseigne d\'abord ton email ci-dessus.'; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname
  });
  status.style.color = error ? '#f77a6a' : '#3fb950';
  status.textContent = error ? '❌ ' + error.message : '✅ Email envoyé — clique sur le lien reçu pour définir ton mot de passe.';
}

// Écran de définition / changement de mot de passe (arrivée depuis le lien email)
function showSetPasswordScreen() {
  document.body.innerHTML = `
    <div style="max-width:340px;margin:80px auto;padding:24px;background:#161b22;border-radius:14px;border:1px solid #30363d;font-family:-apple-system,sans-serif;color:#e6edf3">
      <h2 style="margin-bottom:14px">🔑 Nouveau mot de passe</h2>
      <p style="font-size:.8rem;color:#8b949e;margin-bottom:14px">Choisis ton mot de passe (tu t'en serviras à chaque connexion).</p>
      <input id="new-password" type="password" placeholder="Nouveau mot de passe" autocomplete="new-password"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">
      <button onclick="confirmSetPassword()" style="width:100%;padding:12px;border-radius:8px;border:none;background:#4f8ef7;color:#fff;font-weight:700;cursor:pointer">Valider</button>
      <p id="set-password-status" style="font-size:.75rem;margin-top:10px;color:#f77a6a;text-align:center"></p>
    </div>`;
}

async function confirmSetPassword() {
  const pw = document.getElementById('new-password').value;
  const status = document.getElementById('set-password-status');
  if (!pw || pw.length < 6) { status.textContent = '❌ Mot de passe trop court (6 caractères minimum).'; return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) { status.textContent = '❌ ' + error.message; return; }
  location.reload();
}

// Affiche l'écran "créer ou rejoindre un foyer"
function showHouseholdScreen() {
  document.body.innerHTML = `
    <div style="max-width:340px;margin:80px auto;padding:24px;background:#161b22;border-radius:14px;border:1px solid #30363d;font-family:-apple-system,sans-serif;color:#e6edf3">
      <h2 style="margin-bottom:14px">🏠 Ton foyer</h2>
      <p style="font-size:.8rem;color:#8b949e;margin-bottom:10px">Première connexion ? Crée ton foyer, puis partage le code affiché avec ta compagne pour qu'elle le rejoigne.</p>
      <input id="new-household-name" type="text" placeholder="Nom du foyer (ex: Projet Paris)"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">
      <button onclick="createHousehold()" style="width:100%;padding:12px;border-radius:8px;border:none;background:#4f8ef7;color:#fff;font-weight:700;cursor:pointer;margin-bottom:14px">➕ Créer un nouveau foyer</button>
      <hr style="border-color:#30363d;margin-bottom:14px">
      <p style="font-size:.8rem;color:#8b949e;margin-bottom:6px">Ou rejoindre avec un code reçu :</p>
      <input id="join-code" type="text" placeholder="Code du foyer"
        style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">
      <button onclick="joinHousehold()" style="width:100%;padding:12px;border-radius:8px;border:1px solid #4f8ef7;background:transparent;color:#4f8ef7;font-weight:700;cursor:pointer">Rejoindre</button>
      <p id="household-status" style="font-size:.75rem;margin-top:10px;color:#f77a6a"></p>
    </div>`;
}

async function createHousehold() {
  const nameInput = document.getElementById('new-household-name');
  const name = (nameInput ? nameInput.value.trim() : '') || 'Notre projet';
  const { data: household, error: e1 } = await sb.from('households').insert({ name }).select().single();
  if (e1) { document.getElementById('household-status').textContent = '❌ ' + e1.message; return; }
  const { error: e2 } = await sb.from('household_members').insert({ household_id: household.id, user_id: currentUser.id });
  if (e2) { document.getElementById('household-status').textContent = '❌ ' + e2.message; return; }
  await sb.from('simulation_data').insert({ household_id: household.id });
  setStoredActiveHouseholdId(household.id);
  navigator.clipboard?.writeText(household.id).catch(()=>{});
  alert('🏠 Foyer "' + name + '" créé !\n\nCode à partager avec ta compagne (copié dans le presse-papier) :\n\n' + household.id);
  location.reload();
}

async function joinHousehold() {
  const code = document.getElementById('join-code').value.trim();
  if (!code) return;
  const { data: household, error: e1 } = await sb.from('households').select('id').eq('id', code).single();
  if (e1 || !household) { document.getElementById('household-status').textContent = '❌ Code introuvable.'; return; }
  const { error: e2 } = await sb.from('household_members').insert({ household_id: household.id, user_id: currentUser.id });
  if (e2) { document.getElementById('household-status').textContent = '❌ ' + e2.message; return; }
  setStoredActiveHouseholdId(household.id);
  location.reload();
}

// ── Préférence locale : quel foyer afficher par défaut sur CET appareil ──
function getStoredActiveHouseholdId() {
  try { return localStorage.getItem('simu_active_household_id'); } catch(e) { return null; }
}
function setStoredActiveHouseholdId(id) {
  try { localStorage.setItem('simu_active_household_id', id); } catch(e) { /* tant pis */ }
}

// Liste de tous les foyers dont l'utilisateur est membre : [{id, name}]
let myHouseholds = [];
async function loadMyHouseholds() {
  const { data: memberships } = await sb.from('household_members').select('household_id').eq('user_id', currentUser.id);
  if (!memberships || !memberships.length) { myHouseholds = []; return; }
  const ids = memberships.map(m => m.household_id);
  const { data: households } = await sb.from('households').select('id, name').in('id', ids);
  myHouseholds = (households || []).map(h => ({ id: h.id, name: h.name || 'Sans nom' }));
}

// Point d'entrée : vérifie session → charge la liste des foyers → choisit le foyer actif
async function initAuth() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { showLoginScreen(); return false; }
  currentUser = session.user;

  await loadMyHouseholds();
  if (!myHouseholds.length) { showHouseholdScreen(); return false; }

  const stored = getStoredActiveHouseholdId();
  const match = myHouseholds.find(h => h.id === stored);
  currentHouseholdId = match ? match.id : myHouseholds[0].id;
  setStoredActiveHouseholdId(currentHouseholdId);
  return true; // prêt à charger l'app
}

// ══════════════════════════════════════════
// SUPABASE — SYNCHRONISATION DES DONNÉES
// ══════════════════════════════════════════

// Charge les données du foyer depuis Supabase et les applique aux variables globales.
// Retourne false si rien n'existe encore (foyer tout juste créé) → l'appelant
// pourra alors se replier sur loadLocal() par sécurité.
async function loadFromSupabase() {
  const { data, error } = await sb.from('simulation_data').select('*').eq('household_id', currentHouseholdId).maybeSingle();
  if (error) { console.warn('Erreur chargement Supabase :', error.message); return false; }
  if (!data) return false;
  if (Array.isArray(data.loans) && data.loans.length)   loans    = data.loans;
  if (Array.isArray(data.sections) && data.sections.length) SECTIONS = data.sections;
  if (Array.isArray(data.remb) && data.remb.length)     remb     = data.remb;
  const meta = data.meta || {};
  if (typeof meta.apport === 'number')  apport = meta.apport;
  if (typeof meta.duree === 'number')   duree  = meta.duree;
  applyLoanGroups(meta);
  if (typeof meta.dureeConstructionMois === 'number') dureeConstructionMois = meta.dureeConstructionMois;
  else if (typeof meta.dureeConstructionAns === 'number') dureeConstructionMois = meta.dureeConstructionAns * 12; // migration ancien format (années)
  if (typeof meta.projetStartDate === 'string') projetStartDate = meta.projetStartDate;
  if (typeof meta.nextId === 'number')      nextId     = meta.nextId;
  if (typeof meta.nextRembId === 'number')  nextRembId = meta.nextRembId;
  if (loans.length && loans.some(l=>l.id>=nextId)) nextId = Math.max(...loans.map(l=>l.id))+1;
  if (remb.length && remb.some(l=>l.id>=nextRembId)) nextRembId = Math.max(...remb.map(l=>l.id))+1;
  return true;
}

// Drapeau : évite que notre propre écriture nous déclenche à nous-même un
// rechargement inutile via l'abonnement temps réel ci-dessous.
let _savingToSupabase = false;

async function saveToSupabase() {
  if (!currentHouseholdId || !currentUser) return false;
  _savingToSupabase = true;
  const payload = {
    household_id: currentHouseholdId,
    loans, sections: SECTIONS, remb,
    meta: { apport, duree, loanGroups, nextGroupId, calcMode, dureeConstructionMois, projetStartDate, nextId, nextRembId },
    updated_at: new Date().toISOString(),
    updated_by: currentUser.id
  };
  const { error } = await sb.from('simulation_data').upsert(payload, { onConflict: 'household_id' });
  setTimeout(() => { _savingToSupabase = false; }, 1500); // laisse le temps à l'event temps réel de nous revenir et d'être ignoré
  if (error) { console.warn('Erreur sauvegarde Supabase :', error.message); return false; }
  return true;
}

// Abonnement temps réel : si ta compagne (ou toi sur un autre appareil) sauvegarde,
// on recharge et on ré-affiche automatiquement, sans recharger la page.
function subscribeToSupabaseChanges() {
  sb.channel('simulation_data_' + currentHouseholdId)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'simulation_data',
      filter: 'household_id=eq.' + currentHouseholdId
    }, async (payload) => {
      if (_savingToSupabase) return; // c'est notre propre écriture qui revient, on ignore
      if (payload.new && payload.new.updated_by === currentUser.id) return; // même utilisateur, autre onglet : pas la peine
      await loadFromSupabase();
      refreshAfterImport();
      showSaveStatus('🔄 Mis à jour par ta compagne (ou un autre appareil)', true);
    })
    .subscribe();
}

// Applique le nom du foyer actif aux 3 en-têtes d'onglets
function applyHouseholdNameToHeaders() {
  const h = myHouseholds.find(x => x.id === currentHouseholdId);
  const name = h ? h.name : '';
  ['header-subtitle-prets', 'header-subtitle-budget', 'header-subtitle-echeancier'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = name;
  });
}

// ── Modal "Mon compte" : rappel email, changement de mot de passe, déconnexion ──
function renderAccountModalContent() {
  const container = document.getElementById('account-modal-body');
  if (!container) return;
  container.innerHTML =
    '<div class="fg"><label>Email</label>' +
      '<input type="text" value="' + esc(currentUser ? currentUser.email : '') + '" disabled style="opacity:.6"></div>' +
    '<hr style="border:none;border-top:1px solid #30363d;margin:12px 0">' +
    '<p class="share-modal-desc" style="margin-bottom:6px">Changer de mot de passe</p>' +
    '<input type="password" id="account-new-password" placeholder="Nouveau mot de passe" autocomplete="new-password" ' +
      'style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;box-sizing:border-box">' +
    '<button class="share-modal-btn" onclick="changeMyPassword()">🔑 Mettre à jour le mot de passe</button>' +
    '<p id="account-modal-status" style="font-size:.72rem;margin-top:6px;text-align:center"></p>' +
    '<hr style="border:none;border-top:1px solid #30363d;margin:12px 0">' +
    '<button class="share-modal-btn" style="background:#3a1a1a;border-color:#f7484855;color:#ff6b6b" onclick="logoutAccount()">🚪 Se déconnecter</button>' +
    '<button class="share-modal-btn secondary" onclick="closeAccountModal()">Fermer</button>';
}

function openAccountModal() {
  renderAccountModalContent();
  document.getElementById('account-modal').classList.add('show');
}
function closeAccountModal() {
  document.getElementById('account-modal').classList.remove('show');
}

async function changeMyPassword() {
  const pw = document.getElementById('account-new-password').value;
  const status = document.getElementById('account-modal-status');
  if (!pw || pw.length < 6) { status.style.color = '#f77a6a'; status.textContent = '❌ Mot de passe trop court (6 caractères minimum).'; return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  status.style.color = error ? '#f77a6a' : '#3fb950';
  status.textContent = error ? '❌ ' + error.message : '✅ Mot de passe mis à jour.';
  if (!error) document.getElementById('account-new-password').value = '';
}

// Déconnexion : ferme la session Supabase et renvoie proprement vers l'écran de connexion
async function logoutAccount() {
  const ok = await customConfirm('Te déconnecter de cet appareil ?', '🚪 Déconnexion');
  if (!ok) return;
  await sb.auth.signOut();
  location.reload();
}

// ── Modal de gestion des foyers : renommer, switcher, créer, rejoindre ──
function renderHouseholdModalContent() {
  const container = document.getElementById('household-modal-body');
  if (!container) return;
  const current = myHouseholds.find(h => h.id === currentHouseholdId);
  const optionsHtml = myHouseholds.map(h =>
    '<option value="' + h.id + '"' + (h.id === currentHouseholdId ? ' selected' : '') + '>' + esc(h.name) + '</option>'
  ).join('');
  container.innerHTML =
    '<div class="fg"><label>Nom de ce foyer</label>' +
      '<input type="text" id="household-name-input" value="' + esc(current ? current.name : '') + '"></div>' +
    '<button class="share-modal-btn" onclick="renameHousehold(document.getElementById(\'household-name-input\').value)">✏️ Renommer</button>' +
    '<hr style="border:none;border-top:1px solid #30363d;margin:12px 0">' +
    (myHouseholds.length > 1
      ? '<p class="share-modal-desc" style="margin-bottom:6px">Passer à un autre foyer :</p>' +
        '<select id="household-switch-select" style="width:100%;padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;margin-bottom:10px;font-family:inherit;font-size:.85rem">' + optionsHtml + '</select>' +
        '<button class="share-modal-btn" onclick="switchHousehold(document.getElementById(\'household-switch-select\').value)">🔀 Basculer sur ce foyer</button>' +
        '<hr style="border:none;border-top:1px solid #30363d;margin:12px 0">'
      : '') +
    '<button class="share-modal-btn" onclick="showHouseholdCode()">📋 Copier le code à partager</button>' +
    '<button class="share-modal-btn" onclick="createNewHousehold()">➕ Créer un nouveau foyer</button>' +
    '<button class="share-modal-btn" onclick="joinHouseholdFromModal()">🔗 Rejoindre un autre foyer (code)</button>' +
    '<hr style="border:none;border-top:1px solid #30363d;margin:12px 0">' +
    '<p class="share-modal-desc" style="color:#f77a6a;margin-bottom:6px">⚠️ Zone dangereuse</p>' +
    '<button class="share-modal-btn" style="background:#3a1a1a;border-color:#f7484855;color:#ff6b6b" onclick="deleteHouseholdConfirmed()">🗑️ Supprimer ce foyer définitivement</button>' +
    '<button class="share-modal-btn secondary" onclick="closeHouseholdModal()">Fermer</button>';
}

function openHouseholdModal() {
  renderHouseholdModalContent();
  document.getElementById('household-modal').classList.add('show');
}
function closeHouseholdModal() {
  document.getElementById('household-modal').classList.remove('show');
}

async function renameHousehold(newName) {
  newName = (newName || '').trim();
  if (!newName) return;
  const { error } = await sb.from('households').update({ name: newName }).eq('id', currentHouseholdId);
  if (error) { alert('Erreur : ' + error.message); return; }
  await loadMyHouseholds();
  renderHouseholdModalContent();
  applyHouseholdNameToHeaders();
  showSaveStatus('✏️ Foyer renommé en "' + newName + '"', false);
}

// Changer de foyer actif : rechargement complet, le plus sûr et le plus simple
// (ré-exécute proprement tout le boot : chargement des bonnes données, ré-abonnement
// temps réel sur le bon foyer, etc. — plutôt que de tenter un remplacement à chaud).
function switchHousehold(id) {
  if (!id || id === currentHouseholdId) { closeHouseholdModal(); return; }
  setStoredActiveHouseholdId(id);
  location.reload();
}

async function createNewHousehold() {
  const name = prompt('Nom du nouveau foyer (ex : "Projet maison Lyon") :', 'Nouveau projet');
  if (name === null) return; // annulé
  const finalName = name.trim() || 'Nouveau projet';
  const { data: household, error: e1 } = await sb.from('households').insert({ name: finalName }).select().single();
  if (e1) { alert('Erreur : ' + e1.message); return; }
  const { error: e2 } = await sb.from('household_members').insert({ household_id: household.id, user_id: currentUser.id });
  if (e2) { alert('Erreur : ' + e2.message); return; }
  await sb.from('simulation_data').insert({ household_id: household.id });
  setStoredActiveHouseholdId(household.id);
  navigator.clipboard?.writeText(household.id).catch(()=>{});
  alert('🏠 Foyer "' + finalName + '" créé !\n\nCode à partager (copié dans le presse-papier) :\n\n' + household.id);
  location.reload();
}

async function joinHouseholdFromModal() {
  const code = prompt('Colle le code du foyer à rejoindre :');
  if (!code) return;
  const trimmed = code.trim();
  const { data: household, error: e1 } = await sb.from('households').select('id').eq('id', trimmed).single();
  if (e1 || !household) { alert('Code introuvable.'); return; }
  const { error: e2 } = await sb.from('household_members').insert({ household_id: household.id, user_id: currentUser.id });
  if (e2) { alert('Erreur : ' + e2.message); return; }
  setStoredActiveHouseholdId(household.id);
  location.reload();
}

// Suppression définitive d'un foyer : efface en cascade ses membres et TOUTES
// ses données (prêts, budget, échéancier) pour tout le monde. Confirmation
// obligatoire avant toute action, comme pour les autres actions destructives
// de l'app (resetEcheancier, removeRemb...).
async function deleteHouseholdConfirmed() {
  const current = myHouseholds.find(h => h.id === currentHouseholdId);
  const name = current ? current.name : 'ce foyer';
  const ok = await customConfirm(
    'Supprimer définitivement "' + name + '" ?\n\n' +
    'Cela effacera TOUTES les données (prêts, budget, échéancier) de ce foyer, pour TOUS ses membres (toi ET ta compagne si elle l\'a rejoint).\n\n' +
    'Cette action est IRRÉVERSIBLE.\n\nContinuer ?',
    '🗑️ Suppression du foyer'
  );
  if (!ok) return;
  const { error } = await sb.from('households').delete().eq('id', currentHouseholdId);
  if (error) { alert('Erreur lors de la suppression : ' + error.message); return; }
  const remaining = myHouseholds.filter(h => h.id !== currentHouseholdId);
  if (remaining.length) {
    setStoredActiveHouseholdId(remaining[0].id);
  } else {
    try { localStorage.removeItem('simu_active_household_id'); } catch(e) {}
  }
  location.reload();
}

// Affiche/copie le code du foyer actif (rapide, sans ouvrir tout le modal)
function showHouseholdCode() {
  navigator.clipboard?.writeText(currentHouseholdId).catch(()=>{});
  alert('Code du foyer (copié dans le presse-papier) :\n\n' + currentHouseholdId + '\n\nPartage-le pour que quelqu\'un d\'autre rejoigne ce même foyer.');
}

// ══════════════════════════════════════════
// DONNÉES PARTAGÉES
// ══════════════════════════════════════════
let sharedMensualite = 0; // mensualité totale → emprunt budget
let sharedRevenus    = 0; // revenus couple → taux endettement prêts

// ══════════════════════════════════════════
// ONGLET 1 — PRÊTS
// ══════════════════════════════════════════
const COLORS = ["#4f8ef7","#f74f4f","#4fc97a","#f7c44f","#a04ff7","#f7804f"];
let loans = [{"id":1,"label":"Prêt classique","montant":"160000","taux":"4"},{"id":2,"label":"PTZ","montant":"90000","taux":"0"},{"id":3,"label":"Prêt Famille (Jacquet + Courtois)","montant":"60000","taux":"0"}];
let apport   = 90000;
let nextId   = 4, duree = 25, tauxMoyen = 0, capital = 0;
// Groupes de prêts : chaque prêt appartient à un groupe (loan.groupId) ; chaque groupe a sa propre durée.
let loanGroups = [{"id":1,"label":"Groupe 1","duree":25}];
let nextGroupId = 2;
// Mode de calcul de l'onglet Taux & Prêts : 'mensualite' (durée -> mensualité) ou 'duree' (mensualité testée -> durée)
let calcMode = 'mensualite';
// Sécurité : nextId doit toujours être supérieur à tous les ids existants
if (loans.length && loans.some(l=>l.id>=nextId)) nextId = Math.max(...loans.map(l=>l.id))+1;

const p   = s => parseFloat(String(s).replace(/\s/g,"").replace(",",".")) || 0;
const fmt = (n,d=0) => n.toLocaleString("fr-FR",{maximumFractionDigits:d});

function mensualiteCalc(cap, taux, ans) {
  const n = ans * 12;
  if (taux === 0) return cap / n;
  const r = taux / 100 / 12;
  return cap * r * Math.pow(1+r,n) / (Math.pow(1+r,n) - 1);
}

function normalizeGroups() {
  if (!Array.isArray(loanGroups) || !loanGroups.length) loanGroups = [{id:1,label:"Groupe 1",duree:duree||25}];
  loanGroups.forEach(g => {
    g.duree = Math.min(25, Math.max(5, parseInt(g.duree) || 25));
    // Mensualité testée (mode "Calcul de durée") : null = on part de la mensualité de base du groupe
    g.mCustom = (typeof g.mCustom === 'number' && g.mCustom > 0) ? g.mCustom : null;
    if (typeof g.label !== 'string') g.label = '';
  });
  const ids = new Set(loanGroups.map(g => g.id));
  loans.forEach(l => { if (!ids.has(l.groupId)) l.groupId = loanGroups[0].id; });
  if (loanGroups.some(g => g.id >= nextGroupId)) nextGroupId = Math.max(...loanGroups.map(g => g.id)) + 1;
  duree = loanGroups[0].duree; // compat : ancienne variable globale = durée du 1er groupe
}

// Charge les groupes depuis un objet de données (Supabase meta, sauvegarde locale, import).
// Anciennes données sans groupes : un seul groupe reprenant l'ancienne durée globale.
function applyLoanGroups(src) {
  if (src && Array.isArray(src.loanGroups) && src.loanGroups.length) loanGroups = src.loanGroups;
  else loanGroups = [{id:1,label:"Groupe 1",duree:(src && typeof src.duree === 'number') ? src.duree : duree}];
  if (src && typeof src.nextGroupId === 'number') nextGroupId = src.nextGroupId;
  if (src && (src.calcMode === 'duree' || src.calcMode === 'mensualite')) calcMode = src.calcMode;
}

function groupLabel(g, i) { return g.label || ('Groupe ' + (i+1)); }

function onGroupDuree(gid, el) {
  const g = loanGroups.find(x => x.id === gid);
  if (!g) return;
  g.duree = parseInt(el.value);
  const val = document.getElementById("gdur-" + gid);
  if (val) val.textContent = g.duree;
  el.style.setProperty("--pct", ((g.duree - 5) / 20 * 100) + "%");
  duree = loanGroups[0].duree;
  refreshMensualite();
}

// ── Helpers du mode "Calcul de durée" ──
const SIM_MAX_MOIS = 1200; // 100 ans : au-delà on considère que la mensualité est insuffisante

function fmtDuree(months) {
  months = Math.round(months);
  const a = Math.floor(months / 12), m = months % 12;
  if (a === 0) return m + ' mois';
  return a + (a > 1 ? ' ans' : ' an') + (m ? ' ' + m + ' mois' : '');
}
function fmtDeltaDuree(dMonths) {
  const d = Math.round(dMonths);
  if (d === 0) return 'durée identique';
  return (d < 0 ? '−' : '+') + fmtDuree(Math.abs(d));
}
function fmtDeltaEur(d, dec) {
  if (Math.abs(d) < 0.005) return '0 €';
  return (d < 0 ? '−' : '+') + fmt(Math.abs(d), dec || 0) + ' €';
}
function fmtInputNum(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }

// Simule le remboursement d'un groupe avec une mensualité TOTALE constante M.
// Chaque mois, M est répartie entre les prêts en cours au prorata de leur mensualité de base ;
// quand un prêt est soldé, sa part est automatiquement reportée sur les autres (la somme versée reste M).
// À la mensualité de base (M = M0) tous les prêts se terminent ensemble : on retrouve exactement la durée de base.
// Renvoie [{ pay (part initiale), n (mois du solde), paid (total remboursé) }] ou null si M est trop faible.
function simGroupe(used, base, M) {
  const M0 = base.reduce((s,x) => s + x, 0);
  if (!(M > 0) || !(M0 > 0)) return null;
  const k = M / M0;
  const st = used.map((l, j) => ({ bal: p(l.montant), r: p(l.taux) / 1200, w: base[j] * k, n: 0, paid: 0, done: false, pm: 0, due: 0 }));
  // Garde-fou : la part de chaque prêt doit au moins couvrir ses propres intérêts
  if (st.some(x => x.r > 0 && x.w <= x.bal * x.r + 0.005)) return null;
  let month = 0;
  while (st.some(x => !x.done) && month < SIM_MAX_MOIS) {
    month++;
    let budget = M, pool = st.filter(x => !x.done);
    pool.forEach(x => { x.due = x.bal * (1 + x.r); x.pm = 0; });
    while (pool.length) {
      const W = pool.reduce((s,x) => s + x.w, 0);
      const capped = pool.filter(x => budget * x.w / W >= x.due);
      if (!capped.length) { pool.forEach(x => { x.pm = budget * x.w / W; }); break; }
      capped.forEach(x => { x.pm = x.due; budget -= x.due; });
      pool = pool.filter(x => !capped.includes(x));
    }
    st.forEach(x => {
      if (x.done) return;
      x.paid += x.pm; x.bal = x.due - x.pm;
      if (x.bal <= 0.005) { x.bal = 0; x.done = true; x.n = month; }
    });
  }
  if (st.some(x => !x.done)) return null;
  return st.map(x => ({ pay: x.w, n: x.n, paid: x.paid }));
}

// Calcul d'un groupe dans le mode courant. Dans les deux modes, la même structure est renvoyée.
function calcGroupe(g, gi) {
  const ls   = loans.filter(l => l.groupId === g.id);
  const used = ls.filter(l => p(l.montant) > 0);
  const N0   = g.duree * 12;
  const cap  = used.reduce((s,l) => s + p(l.montant), 0);
  const int  = used.reduce((s,l) => s + p(l.montant) * p(l.taux) / 100, 0);
  // Mensualité "de base" : celle du mode "Calcul de mensualité" pour la durée du groupe
  const base = used.map(l => mensualiteCalc(p(l.montant), p(l.taux), g.duree));
  const M0   = base.reduce((s,x) => s + x, 0);
  const c = { g, gi, ls, cap, taux: cap > 0 ? int / cap * 100 : 0, M0, N0, tot0: M0 * N0, valid: true };

  if (calcMode === 'duree' && M0 > 0) {
    const M = g.mCustom != null ? g.mCustom : M0;
    const sim = simGroupe(used, base, M);
    c.m = M;
    c.valid = !!sim;
    c.rows = used.map((l, j) => ({ l, i: loans.indexOf(l), pay: sim ? sim[j].pay : base[j] * M / M0, n: sim ? sim[j].n : Infinity, paid: sim ? sim[j].paid : Infinity }));
    c.n   = sim ? Math.max(...sim.map(r => r.n)) : Infinity;
    c.tot = sim ? sim.reduce((s,r) => s + r.paid, 0) : Infinity;
    // Bornes du curseur : de ~50 ans (mensualité mini) à ~1/3 de la durée de base (mini 2 ans)
    const shortY = Math.max(2, Math.round(g.duree / 3));
    const kmin = Math.max(...used.map((l,j) => mensualiteCalc(p(l.montant), p(l.taux), 50) / base[j]));
    const kmax = Math.min(...used.map((l,j) => mensualiteCalc(p(l.montant), p(l.taux), shortY) / base[j]));
    c.minM = M0 * kmin; c.maxM = M0 * Math.max(kmax, kmin * 1.5);
  } else {
    c.rows = used.map((l, j) => ({ l, i: loans.indexOf(l), pay: base[j], n: N0, paid: base[j] * N0 }));
    c.m = M0; c.n = N0; c.tot = M0 * N0;
  }
  return c;
}

// Met à jour les contrôles (curseur, champ, textes) d'un groupe en mode "Calcul de durée"
function refreshGroupeDuree(c) {
  const id = c.g.id;
  const rng = document.getElementById('gms-' + id), inp = document.getElementById('gmv-' + id);
  const delta = document.getElementById('gd-' + id), rst = document.getElementById('gmr-' + id);
  if (!rng) return;
  const hasCap = c.M0 > 0;
  rng.disabled = !hasCap;
  if (hasCap) {
    const range = c.maxM - c.minM;
    const step = range > 2500 ? 10 : range > 400 ? 5 : 1;
    const lo = Math.floor(c.minM / step) * step, hi = Math.ceil(c.maxM / step) * step;
    rng.min = lo; rng.max = hi; rng.step = step; rng.value = Math.min(hi, Math.max(lo, c.m));
    rng.style.setProperty('--pct', (Math.min(1, Math.max(0, (c.m - lo) / (hi - lo))) * 100) + '%');
    const tl = document.getElementById('gmin-' + id), th = document.getElementById('gmax-' + id);
    if (tl) tl.textContent = fmt(lo) + ' €'; if (th) th.textContent = fmt(hi) + ' €';
  }
  if (inp && document.activeElement !== inp) inp.value = hasCap ? fmtInputNum(c.m) : '';
  if (rst) rst.style.display = (hasCap && c.g.mCustom != null) ? 'block' : 'none';
  if (!delta) return;
  if (!hasCap) { delta.innerHTML = ''; return; }
  if (!c.valid) {
    delta.innerHTML = '<span class="warn">⚠️ Mensualité trop faible : elle ne couvre pas les intérêts (ou dépasse 100 ans)</span>';
    return;
  }
  const dM = c.m - c.M0, dN = c.n - c.N0, dI = c.tot - c.tot0;
  const cls = v => v < -0.005 ? 'good' : v > 0.005 ? 'bad' : '';
  delta.innerHTML =
    'Base : ' + fmt(c.M0, 2) + ' €/mois sur ' + c.g.duree + ' ans<br>' +
    (Math.abs(dM) < 0.005
      ? '= mensualité de base'
      : fmtDeltaEur(dM, 0) + '/mois → <span class="' + cls(dN) + '">' + fmtDeltaDuree(dN) + '</span>' +
        ' · intérêts <span class="' + cls(dI) + '">' + fmtDeltaEur(dI, 0) + '</span>');
}

function refreshMensualite() {
  const disp = document.getElementById("mensualite-display");
  const det  = document.getElementById("mensualite-details");
  const phasesEl = document.getElementById("men-phases");
  const impactEl = document.getElementById("men-impact");
  const titleEl  = document.getElementById("men-title");
  const dureeMode = calcMode === 'duree';
  if (titleEl) titleEl.textContent = dureeMode ? 'Durée de remboursement' : 'Mensualité estimée';

  // Calcul par groupe, puis agrégat global
  const calc = loanGroups.map((g, gi) => calcGroupe(g, gi));

  // Mini-récap de chaque groupe (sous son curseur)
  calc.forEach(c => {
    const el = document.getElementById("gm-" + c.g.id);
    if (el) {
      if (c.cap <= 0) el.innerHTML = 'Renseignez les prêts de ce groupe';
      else if (dureeMode) el.innerHTML = (c.valid ? '<b>' + fmtDuree(c.n) + '</b>' : '<b>—</b>') + ' · ' + fmt(c.cap) + ' € · taux moyen ' + c.taux.toFixed(2) + '%';
      else el.innerHTML = '<b>' + fmt(c.m, 2) + ' €/mois</b> · ' + fmt(c.cap) + ' € · taux moyen ' + c.taux.toFixed(2) + '%';
    }
    if (dureeMode) refreshGroupeDuree(c);
  });

  if (capital <= 0) {
    disp.innerHTML = '<div class="mensualite-placeholder">Renseignez vos prêts ci-dessus</div>';
    det.classList.remove("show");
    if (phasesEl) phasesEl.innerHTML = '';
    if (impactEl) impactEl.innerHTML = '';
    sharedMensualite = 0;
    syncMensualiteToBudget();
    return;
  }

  const active   = calc.filter(c => c.cap > 0);
  const allValid = active.every(c => c.valid);
  const mTotal   = calc.reduce((s,c) => s + c.m, 0);   // mensualité totale (tous prêts en cours) : c'est elle qui est liée au Budget
  const total    = allValid ? calc.reduce((s,c) => s + (c.cap > 0 ? c.tot : 0), 0) : 0;
  const interets = total - capital;
  const maxN     = allValid ? Math.max(...active.map(c => c.n)) : 0;

  if (dureeMode) {
    const a = Math.floor(Math.round(maxN) / 12), mo = Math.round(maxN) % 12;
    disp.innerHTML = allValid
      ? '<div class="mensualite-value">' + a + ' <span class="mensualite-unit">an' + (a > 1 ? 's' : '') + '</span>' +
        (mo ? ' ' + mo + ' <span class="mensualite-unit">mois</span>' : '') + '</div>'
      : '<div class="mensualite-value">—</div>';
    // Impact global par rapport à la mensualité de base
    if (impactEl) {
      const M0T = active.reduce((s,c) => s + c.M0, 0);
      const N0T = Math.max(...active.map(c => c.N0));
      const T0  = active.reduce((s,c) => s + c.tot0, 0);
      const cls = v => v < -0.005 ? 'good' : v > 0.005 ? 'bad' : '';
      let h = '<div>💶 <b style="color:#e8edf5">' + fmt(mTotal, 2) + ' €/mois</b> testés · base ' + fmt(M0T, 2) + ' €/mois sur ' + fmtDuree(N0T) +
              (Math.abs(mTotal - M0T) >= 0.005 ? ' (' + fmtDeltaEur(mTotal - M0T, 0) + '/mois)' : '') + '</div>';
      if (allValid) {
        h += '<div>⏱️ <span class="' + cls(maxN - N0T) + '">' + fmtDeltaDuree(maxN - N0T) + '</span> vs la durée de base</div>' +
             '<div>💰 Intérêts : <span class="' + cls(total - T0) + '">' + fmtDeltaEur(total - T0, 0) + '</span> vs la base</div>';
      } else {
        h += '<div class="warn">⚠️ Une mensualité est trop faible pour rembourser le groupe (intérêts non couverts).</div>';
      }
      impactEl.innerHTML = h;
    }
  } else {
    disp.innerHTML = '<div class="mensualite-value">'+fmt(mTotal,2)+' <span class="mensualite-unit">€/mois</span></div>';
    if (impactEl) impactEl.innerHTML = '';
  }

  document.getElementById("cout-total").textContent     = allValid ? fmt(total)+" €" : "—";
  document.getElementById("cout-interets").textContent  = allValid ? fmt(interets)+" €" : "—";
  document.getElementById("nb-mensualites").textContent = allValid ? maxN : "—";
  document.getElementById("bar-cap").style.width = allValid ? (capital/total*100)+"%" : "100%";
  document.getElementById("bar-int").style.width = allValid ? (interets/total*100)+"%" : "0%";
  det.classList.add("show");

  // Phases : quand un prêt (ou un groupe) se termine avant les autres, la mensualité baisse
  if (phasesEl) {
    const ends = allValid ? [...new Set(active.map(c => c.n))].sort((a,b) => a-b) : [];
    phasesEl.innerHTML = ends.slice(0, -1).map(n => {
      const after = active.filter(c => c.n > n).reduce((s,c) => s + c.m, 0);
      return '<span>Après ' + fmtDuree(n) + ' : <b style="color:#4fc97a">' + fmt(after,2) + ' €/mois</b></span>';
    }).join('');
  }

  // Détail : par groupe (si plusieurs) puis par prêt
  const menLoans = document.getElementById("men-loans");
  if (menLoans) {
    const multi = loanGroups.length > 1;
    menLoans.innerHTML = active.map(c => {
      const head = multi
        ? '<div class="men-group-head"><span>' + esc(groupLabel(c.g, c.gi)) + ' · ' + (c.valid ? fmtDuree(c.n) : '—') + '</span><span>' + fmt(c.m,2) + ' €/mois</span></div>'
        : '';
      const rows = c.rows.map(({l,i,pay,n,paid}) => {
          const color = COLORS[i % COLORS.length];
          const pct   = mTotal > 0 ? pay / mTotal * 100 : 0;
          const label = l.label || ('Prêt ' + (i+1));
          const sub = dureeMode
            ? '<div class="men-loan-sub">' + (isFinite(n) ? 'Soldé après ' + fmtDuree(n) + ' · intérêts ' + fmt(Math.max(0, Math.round(paid - p(l.montant)))) + ' €' : '⚠️ mensualité insuffisante') + '</div>'
            : '';
          return '<div class="men-loan-row">' +
            '<div class="men-loan-dot" style="background:'+color+'"></div>' +
            '<div class="men-loan-label" title="'+esc(label)+'">'+esc(label)+'</div>' +
            '<div class="men-loan-bar-bg"><div class="men-loan-bar" style="width:'+pct.toFixed(1)+'%;background:'+color+'"></div></div>' +
            '<div class="men-loan-amt" style="color:'+color+'">'+fmt(pay,2)+' €/mois</div>' +
            '<div class="men-loan-pct">'+pct.toFixed(0)+'%</div>' +
          '</div>' + sub;
        }).join('');
      return head + rows;
    }).join('');
  }

  // Lien avec l'onglet Budget familial : la mensualité du mode courant
  // (mensualité calculée, ou mensualité testée en mode "Calcul de durée")
  sharedMensualite = Math.round(mTotal);
  syncMensualiteToBudget();
  refreshEndettement();
}

// ── Mode de calcul + contrôles de mensualité testée ──
function updateCalcModeUI() {
  document.querySelectorAll('#calc-mode button').forEach(b => b.classList.toggle('active', b.dataset.mode === calcMode));
}
function setCalcMode(mode) {
  if (mode !== 'mensualite' && mode !== 'duree') return;
  if (calcMode === mode) return;
  calcMode = mode;
  renderLoans(); // reconstruit les contrôles des groupes (curseur de durée <-> curseur de mensualité)
}
function onGroupMensSlider(gid, el) {
  const g = loanGroups.find(x => x.id === gid);
  if (!g) return;
  g.mCustom = parseFloat(el.value) || null;
  const inp = document.getElementById('gmv-' + gid);
  if (inp) inp.value = g.mCustom ? fmtInputNum(g.mCustom) : '';
  refreshMensualite();
}
function onGroupMensInput(gid, el) {
  const g = loanGroups.find(x => x.id === gid);
  if (!g) return;
  const v = p(el.value.replace(/[^0-9.,]/g, ''));
  g.mCustom = v > 0 ? v : null; // champ vide = retour à la mensualité de base
  refreshMensualite();
}
function resetGroupMens(gid) {
  const g = loanGroups.find(x => x.id === gid);
  if (!g) return;
  g.mCustom = null;
  const inp = document.getElementById('gmv-' + gid);
  if (inp) inp.value = '';
  refreshMensualite();
}

function syncMensualiteToBudget() {
  // Met à jour la ligne emprunt dans SECTIONS
  const sec = SECTIONS.find(s=>s.id==="logement");
  if (!sec) return;
  const row = sec.rows.find(r=>r.id==="emprunt");
  if (!row) return;
  row.val = sharedMensualite;
  // Mise à jour du champ input dans le DOM si visible
  const inp = document.querySelector("[data-linked-emprunt]");
  if (inp) { inp.value = sharedMensualite; }
  bilan();
}

function refreshEndettement() {
  const el = document.getElementById("endet-content");
  if (sharedRevenus <= 0) {
    el.innerHTML = '<div class="endet-no-rev">Renseignez vos revenus dans l\'onglet Budget pour voir votre taux d\'endettement.</div>';
    return;
  }
  const taux = sharedMensualite / sharedRevenus * 100;
  const color = taux > 35 ? "#f77a6a" : taux > 30 ? "#f7c44f" : "#4fc97a";
  const barW  = Math.min(taux / 50 * 100, 100);
  el.innerHTML =
    '<div class="endet-body">'+
      '<div class="endet-left">'+
        '<div class="endet-sub">Mensualité '+fmt(sharedMensualite)+' € / Revenus '+fmt(sharedRevenus)+' €</div>'+
        '<div class="endet-bar-bg"><div class="endet-bar" style="width:'+barW+'%;background:'+color+'"></div></div>'+
        '<div class="endet-limit">Seuil max bancaire : 35%</div>'+
      '</div>'+
      '<div class="endet-pct" style="color:'+color+'">'+taux.toFixed(1)+'%</div>'+
    '</div>';
}

function updateApport(val) {
  apport = p(val);
  refreshProjet();
}

function refreshProjet() {
  const bloc  = document.getElementById("projet-total");
  const valEl = document.getElementById("projet-value");
  if (capital > 0 || apport > 0) {
    bloc.classList.add("show");
    valEl.textContent = fmt(capital + apport)+" €";
  } else { bloc.classList.remove("show"); }
}

function addLoan(gid) {
  const g = loanGroups.find(x => x.id === gid) || loanGroups[0];
  loans.push({id:nextId++,label:"",montant:"",taux:"",groupId:g.id});
  renderLoans();
}
function removeLoan(id) { if(loans.length>1){ loans=loans.filter(l=>l.id!==id); renderLoans(); } }
function updateLoan(id,field,val) { loans=loans.map(l=>l.id===id?{...l,[field]:val}:l); refreshPrets(); }
function moveLoan(id, dir) {
  // Monte/descend le prêt à l'intérieur de son groupe
  const loan = loans.find(l=>l.id===id);
  if (!loan) return;
  const same = loans.filter(l=>l.groupId===loan.groupId);
  const j = same.indexOf(loan);
  const other = dir==='up' ? same[j-1] : same[j+1];
  if (!other) return;
  const a = loans.indexOf(loan), b = loans.indexOf(other);
  [loans[a], loans[b]] = [loans[b], loans[a]];
  renderLoans();
}
function moveLoanToGroup(id, gid) {
  const loan = loans.find(l=>l.id===id);
  if (!loan) return;
  loan.groupId = parseInt(gid);
  renderLoans();
}

function addGroup() {
  const g = {id:nextGroupId++, label:"Groupe "+(loanGroups.length+1), duree:25};
  loanGroups.push(g);
  loans.push({id:nextId++,label:"",montant:"",taux:"",groupId:g.id});
  renderLoans();
}
async function removeGroup(gid) {
  if (loanGroups.length <= 1) return;
  const ls = loans.filter(l=>l.groupId===gid);
  if (ls.some(l => p(l.montant) > 0)) {
    const ok = await customConfirm('Supprimer ce groupe et ses ' + ls.length + ' prêt(s) ?', '🗑️ Suppression du groupe');
    if (!ok) return;
  }
  loanGroups = loanGroups.filter(g=>g.id!==gid);
  loans = loans.filter(l=>l.groupId!==gid);
  if (!loans.length) loans.push({id:nextId++,label:"",montant:"",taux:"",groupId:loanGroups[0].id});
  renderLoans();
}
function onGroupLabel(gid, val) {
  const g = loanGroups.find(x=>x.id===gid);
  if (g) g.label = val;
  refreshMensualite();
  document.querySelectorAll('.loan-group-select option[value="'+gid+'"]').forEach(o => { o.textContent = val || ('Groupe ' + (loanGroups.indexOf(g)+1)); });
}

function refreshPrets() {
  loans.forEach((loan,i)=>{
    const el=document.getElementById("s"+loan.id);
    if (!el) return;
    const m=p(loan.montant), t=p(loan.taux);
    el.style.display=m>0?"block":"none";
    if (m>0) el.innerHTML=fmt(m)+" € × "+t+"% = <span>"+fmt(m*t/100)+" €/an</span>";
  });
  const tot = loans.reduce((s,l)=>s+p(l.montant),0);
  const int = loans.reduce((s,l)=>s+p(l.montant)*p(l.taux)/100,0);
  capital   = tot;
  tauxMoyen = tot>0 ? int/tot*100 : 0;
  const result = document.getElementById("result");
  if (tot>0) {
    result.classList.add("visible");
    document.getElementById("result-rate").innerHTML = tauxMoyen.toFixed(2)+"<sup>%</sup>";
    document.getElementById("stat-total").textContent    = fmt(tot)+" €";
    document.getElementById("stat-interets").textContent = fmt(int)+" €";
    const bar=document.getElementById("bar-track"), leg=document.getElementById("bar-legend");
    bar.innerHTML=""; leg.innerHTML="";
    loans.forEach((loan,i)=>{
      const m=p(loan.montant), pct=tot>0?m/tot*100:0;
      if (pct>0) {
        const s=document.createElement("div"); s.className="bar-segment";
        s.style.width=pct+"%"; s.style.background=COLORS[i%COLORS.length]; bar.appendChild(s);
        const l=document.createElement("span"); l.className="legend-item"; l.style.color=COLORS[i%COLORS.length];
        l.textContent="▪ "+(loan.label||"Prêt "+(i+1))+" "+pct.toFixed(0)+"%"; leg.appendChild(l);
      }
    });
  } else { result.classList.remove("visible"); }
  refreshMensualite();
  refreshProjet();
}

function renderLoans() {
  normalizeGroups();
  updateCalcModeUI();
  const c=document.getElementById("loans"); c.innerHTML="";
  const multi = loanGroups.length > 1;
  loanGroups.forEach((g, gi) => {
    const box = document.createElement("div");
    box.className = "loan-group";
    const pct = ((g.duree - 5) / 20 * 100);
    box.innerHTML =
      '<div class="group-header">'+
        '<input class="group-label" type="text" placeholder="Groupe '+(gi+1)+'" value="'+esc(g.label)+'"'+
          ' oninput="onGroupLabel('+g.id+',this.value)" />'+
        (multi?'<button class="btn-remove" onclick="removeGroup('+g.id+')" title="Supprimer ce groupe">×</button>':'')+
      '</div>'+
      (calcMode === 'duree'
        ? '<div class="group-slider">'+
            '<div class="slider-row">'+
              '<input type="range" id="gms-'+g.id+'" min="0" max="100" step="1" value="0" style="--pct:0%"'+
                ' oninput="onGroupMensSlider('+g.id+',this)" />'+
              '<div class="mens-input-wrap"><input type="text" inputmode="decimal" id="gmv-'+g.id+'" placeholder="Mensualité"'+
                ' oninput="onGroupMensInput('+g.id+',this)" onblur="refreshMensualite()" /><span>€/mois</span></div>'+
            '</div>'+
            '<div class="slider-ticks"><span id="gmin-'+g.id+'"></span><span id="gmax-'+g.id+'"></span></div>'+
            '<div class="group-mini" id="gm-'+g.id+'"></div>'+
            '<div class="group-delta" id="gd-'+g.id+'"></div>'+
            '<button type="button" class="btn-reset-base" id="gmr-'+g.id+'" style="display:none" onclick="resetGroupMens('+g.id+')">↺ Revenir à la mensualité de base</button>'+
          '</div>'
        : '<div class="group-slider">'+
            '<div class="slider-row">'+
              '<input type="range" min="5" max="25" step="1" value="'+g.duree+'" style="--pct:'+pct+'%"'+
                ' oninput="onGroupDuree('+g.id+',this)" />'+
              '<div class="slider-years"><span id="gdur-'+g.id+'">'+g.duree+'</span> ans</div>'+
            '</div>'+
            '<div class="slider-ticks"><span>5</span><span>10</span><span>15</span><span>20</span><span>25 ans</span></div>'+
            '<div class="group-mini" id="gm-'+g.id+'"></div>'+
          '</div>');
    const groupLoansList = loans.filter(l => l.groupId === g.id);
    groupLoansList.forEach((loan, j) => {
      const i = loans.indexOf(loan);
      const color=COLORS[i%COLORS.length];
      const d=document.createElement("div");
      d.className="loan-card"; d.style.setProperty("--accent",color);
      const isFirst=j===0, isLast=j===groupLoansList.length-1;
      const sel = multi
        ? '<select class="loan-group-select" onchange="moveLoanToGroup('+loan.id+',this.value)" title="Changer de groupe">'+
            loanGroups.map((gg,k)=>'<option value="'+gg.id+'"'+(gg.id===g.id?' selected':'')+'>'+esc(groupLabel(gg,k))+'</option>').join('')+
          '</select>'
        : '';
      d.innerHTML=
        '<div class="loan-header">'+
          '<input class="loan-label" type="text" placeholder="Prêt '+(i+1)+'" value="'+esc(loan.label)+'"'+
            ' oninput="loans.find(l=>l.id==='+loan.id+').label=this.value;refreshPrets();" />'+
          sel+
          '<div class="loan-move-btns">'+
            '<button class="btn-move" onclick="moveLoan('+loan.id+',\'up\')" '+(isFirst?'disabled':'')+' title="Monter">↑</button>'+
            '<button class="btn-move" onclick="moveLoan('+loan.id+',\'down\')" '+(isLast?'disabled':'')+' title="Descendre">↓</button>'+
          '</div>'+
          (loans.length>1?'<button class="btn-remove" onclick="removeLoan('+loan.id+')">×</button>':'')+
        '</div>'+
        '<div class="loan-inputs">'+
          '<div class="input-wrap montant">'+
            '<input type="text" inputmode="numeric" placeholder="Montant" value="'+loan.montant+'"'+
              ' oninput="updateLoan('+loan.id+',\'montant\',this.value.replace(/[^0-9.,]/g,\'\'))" />'+
            '<span class="input-unit">€</span></div>'+
          '<div class="input-wrap taux">'+
            '<input type="text" inputmode="decimal" placeholder="Taux" value="'+loan.taux+'"'+
              ' oninput="updateLoan('+loan.id+',\'taux\',this.value.replace(/[^0-9.,]/g,\'\'))" />'+
            '<span class="input-unit">%</span></div>'+
        '</div>'+
        '<div class="loan-summary" id="s'+loan.id+'" style="display:none"></div>';
      box.appendChild(d);
    });
    const add = document.createElement("button");
    add.className = "btn-add";
    add.textContent = "+ AJOUTER UN PRÊT";
    add.setAttribute("onclick", "addLoan(" + g.id + ")");
    box.appendChild(add);
    c.appendChild(box);
  });
  refreshPrets();
}

// ══════════════════════════════════════════
// ONGLET 2 — BUDGET
// ══════════════════════════════════════════
let SECTIONS = [{"id":"revenus","label":"REVENUS MENSUELS","icon":"🟢","cls":"sg","isRevenu":true,"rows":[{"id":"s1","label":"Salaire net conjoint 1","val":2500,"note":"Modifiable","fixed":true},{"id":"s2","label":"Salaire net conjoint 2","val":2500,"note":"Modifiable","fixed":true},{"id":"caf","label":"Allocations CAF (APL, PAJE…)","val":0,"note":"À vérifier après naissance","fixed":false},{"id":"other","label":"Location Parking","val":80,"note":"Optionnel","fixed":false}]},{"id":"logement","label":"CHARGES LOGEMENT","icon":"🏠","cls":"sb","rows":[{"id":"emprunt","label":"Emprunt immobilier","val":1345,"note":"🔗 Lié à l'onglet Prêts","fixed":true},{"id":"copro","label":"Charges de copropriété","val":300,"note":"Vos données","fixed":true},{"id":"taxe","label":"Taxe foncière (÷12)","val":300,"note":"Vos données","fixed":true},{"id":"travaux","label":"Provision travaux / entretien","val":50,"note":"","fixed":false}]},{"id":"vie","label":"VIE QUOTIDIENNE","icon":"🛒","cls":"sp","rows":[{"id":"courses","label":"Courses alimentaires","val":300,"note":"Vos données","fixed":true},{"id":"resto","label":"Restaurants","val":50,"note":"","fixed":false},{"id":"veto","label":"Vêtements","val":100,"note":"","fixed":false},{"id":"loisirs","label":"Loisirs / sorties / culture","val":100,"note":"","fixed":false},{"id":"stream","label":"Streaming / abonnements","val":30,"note":"Netflix, Spotify…","fixed":false},{"id":"u1780473371299","label":"Train","val":150,"note":"","fixed":false}]},{"id":"factures","label":"FACTURES & CHARGES FIXES","icon":"⚡","cls":"so","rows":[{"id":"elec","label":"Électricité / gaz","val":60,"note":"Vos données","fixed":true},{"id":"mut","label":"Mutuelles santé (×2)","val":100,"note":"","fixed":false},{"id":"impot","label":"Impôt sur le revenu (÷12)","val":0,"note":"À vérifier","fixed":false},{"id":"u1780473056383","label":"Assurance habitation","val":80,"note":"MMA","fixed":false},{"id":"u1780473119760","label":"Internet / box","val":25,"note":"Free","fixed":false},{"id":"u1780473142201","label":"Abonnement téléphone","val":40,"note":"","fixed":false},{"id":"u1780473176333","label":"Transport (Navigo)","val":100,"note":"Reste après remboursement employeur","fixed":false}]},{"id":"bebe","label":"PROJET BÉBÉ","icon":"👶","cls":"sk","rows":[{"id":"creche","label":"Crèche / assistante maternelle","val":700,"note":"Vos données","fixed":true},{"id":"alim","label":"Alimentation bébé","val":80,"note":"Lait, repas — estimé","fixed":false},{"id":"couche","label":"Couches / hygiène bébé","val":60,"note":"Estimé","fixed":false},{"id":"bveto","label":"Vêtements / équipement bébé","val":50,"note":"Estimé mensuel","fixed":false},{"id":"bmed","label":"Médecin / pharmacie bébé","val":50,"note":"Estimé","fixed":false}]},{"id":"epargne","label":"ÉPARGNE & SÉCURITÉ","icon":"💎","cls":"st","rows":[{"id":"eprec","label":"Épargne de précaution (Livret A)","val":0,"note":"Min. 3-6 mois de salaires","fixed":false},{"id":"eret","label":"Livret enfant","val":100,"note":"Scolarité","fixed":false}]}];

let modalState = null;

function eur(n){ return new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n); }
function pctB(n,t){ return t ? (Math.abs(n)/t*100).toFixed(1)+'%' : ''; }
function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function totSec(sec){ return sec.rows.reduce((s,r)=>s+(parseFloat(r.val)||0),0); }
function revTotal(){ return totSec(SECTIONS[0]); }
function setEl(id,v){ const e=document.getElementById(id); if(e) e.textContent=v; }

function renderBudget(){
  const app = document.getElementById('app');
  app.innerHTML = SECTIONS.map(sec => {
    const rev = revTotal();
    const rows = sec.rows.map(r => {
      const v = parseFloat(r.val)||0;
      const isLinked = sec.id==='logement' && r.id==='emprunt';
      return '<div class="row">'+
        '<div><div class="row-lbl">'+esc(r.label)+'</div>'+(r.note?'<div class="row-note">'+esc(r.note)+'</div>':'')+
        (isLinked?'<div class="link-badge">🔗 Lié aux prêts</div>':'')+
        '</div>'+
        '<div class="row-amt"><input type="number" value="'+r.val+'" min="0"'+(isLinked?' class="linked" data-linked-emprunt="1"':'')+
          ' oninput="updB(\''+sec.id+'\',\''+r.id+'\',this.value)"></div>'+
        '<div class="row-pct">'+pctB(v,rev)+'</div>'+
        '<div class="row-act">'+
          '<button class="btn-icon" onclick="editRow(\''+sec.id+'\',\''+r.id+'\')" title="Éditer">✏️</button>'+
          (r.fixed?'<span style="width:22px"></span>':'<button class="btn-icon" onclick="delRow(\''+sec.id+'\',\''+r.id+'\')" title="Supprimer">🗑</button>')+
        '</div></div>';
    }).join('');
    const t = totSec(sec);
    const tPct = sec.isRevenu ? '100%' : pctB(t, rev);
    return '<div class="section '+sec.cls+'">'+
      '<div class="sec-hdr" onclick="toggle(this)">'+sec.icon+' '+sec.label+' <span class="chev">▼</span></div>'+
      '<div class="sec-body">'+
        '<div class="col-hdr"><span>Poste</span><span>Montant</span><span>%</span><span>Edit</span></div>'+
        rows+
        '<div class="add-row" onclick="addRow(\''+sec.id+'\')">＋ Ajouter une ligne</div>'+
        '<div class="total-row" style="color:inherit"><span>'+sec.icon+' Total</span><span>'+eur(t)+'</span><span>'+tPct+'</span><span></span></div>'+
      '</div></div>';
  }).join('');
  document.querySelectorAll('.sec-body').forEach(b=>b.style.maxHeight=(b.scrollHeight+4000)+'px');
  // sync mensualite liée si déjà calculée
  if (sharedMensualite > 0) {
    const inp = document.querySelector("[data-linked-emprunt]");
    if (inp) inp.value = sharedMensualite;
  }
  bilan();
}

function toggle(hdr){
  const body=hdr.nextElementSibling;
  const isOpen=body.style.maxHeight&&body.style.maxHeight!=='0px';
  body.style.maxHeight=isOpen?'0px':(body.scrollHeight+4000)+'px';
  hdr.classList.toggle('closed',isOpen);
}

function updB(secId, rowId, v){
  const sec=SECTIONS.find(s=>s.id===secId);
  const row=sec.rows.find(r=>r.id===rowId);
  row.val=parseFloat(v)||0;
  // Si on modifie les revenus → mettre à jour le taux d'endettement dans l'onglet prêts
  if (secId==='revenus') {
    sharedRevenus = revTotal();
    refreshEndettement();
  }
  bilan();
  const rev=revTotal();
  const rowEl=document.querySelector("[oninput*=\"'"+secId+"','"+rowId+"'\"]");
  if(rowEl) rowEl.closest('.row').querySelector('.row-pct').textContent=pctB(row.val,rev);
  const allSecs=document.querySelectorAll('.section');
  const secIdx=SECTIONS.indexOf(sec);
  if(allSecs[secIdx]){
    const trow=allSecs[secIdx].querySelector('.total-row');
    const spans=trow.querySelectorAll('span');
    spans[1].textContent=eur(totSec(sec));
    if(!sec.isRevenu) spans[2].textContent=pctB(totSec(sec),rev);
  }
}

function bilan(){
  const rev=totSec(SECTIONS[0]);
  sharedRevenus=rev;
  const log=totSec(SECTIONS[1]), vie=totSec(SECTIONS[2]);
  const fac=totSec(SECTIONS[3]), beb=totSec(SECTIONS[4]), epa=totSec(SECTIONS[5]);
  const dep=log+vie+fac+beb+epa, reste=rev-dep;
  setEl('b_rev',eur(rev));
  setEl('b_log',eur(log)); setEl('bp_log','('+pctB(log,rev)+')');
  setEl('b_vie',eur(vie)); setEl('bp_vie','('+pctB(vie,rev)+')');
  setEl('b_fac',eur(fac)); setEl('bp_fac','('+pctB(fac,rev)+')');
  setEl('b_beb',eur(beb)); setEl('bp_beb','('+pctB(beb,rev)+')');
  setEl('b_epa',eur(epa)); setEl('bp_epa','('+pctB(epa,rev)+')');
  setEl('b_dep',eur(dep));
  const re=document.getElementById('b_reste');
  if(re){ re.textContent=eur(reste); re.style.color=reste<0?'#ff7b72':reste<400?'#e3b341':'#ffd700'; }
  setEl('b_reste_p',rev?(reste/rev*100).toFixed(1)+'% du revenu':'');
  const pp=document.getElementById('b_pp');
  if(pp){ pp.textContent=eur(reste/2); pp.style.color=reste<0?'#ff7b72':reste<800?'#e3b341':'#ffd700'; }
  const emprunt=(SECTIONS[1].rows.find(r=>r.id==='emprunt')||{}).val||0;
  const taux=rev?emprunt/rev*100:0;
  const bar=document.getElementById('endet2_bar');
  if(bar){ bar.style.width=Math.min(taux/50*100,100)+'%'; bar.style.background=taux>35?'#ff7b72':taux>30?'#e3b341':'#3fb950'; }
  const ev=document.getElementById('endet2_val');
  if(ev){ ev.textContent=taux.toFixed(1)+'%'; ev.style.color=taux>35?'#ff7b72':taux>30?'#e3b341':'#3fb950'; }
  refreshEndettement();
}

function addRow(secId){
  modalState={mode:'add',secId};
  document.getElementById('m-title').textContent='＋ Ajouter une ligne';
  document.getElementById('m-lbl').value=''; document.getElementById('m-amt').value=''; document.getElementById('m-note').value='';
  document.getElementById('overlay').classList.add('open');
  setTimeout(()=>document.getElementById('m-lbl').focus(),100);
}
function editRow(secId,rowId){
  const row=SECTIONS.find(s=>s.id===secId).rows.find(r=>r.id===rowId);
  modalState={mode:'edit',secId,rowId};
  document.getElementById('m-title').textContent='✏️ Modifier';
  document.getElementById('m-lbl').value=row.label; document.getElementById('m-amt').value=row.val; document.getElementById('m-note').value=row.note||'';
  document.getElementById('overlay').classList.add('open');
  setTimeout(()=>document.getElementById('m-lbl').focus(),100);
}
function delRow(secId,rowId){
  SECTIONS.find(s=>s.id===secId).rows=SECTIONS.find(s=>s.id===secId).rows.filter(r=>r.id!==rowId);
  renderBudget();
}
function closeModal(){ document.getElementById('overlay').classList.remove('open'); modalState=null; }
function saveModal(){
  const lbl=document.getElementById('m-lbl').value.trim();
  if(!lbl){ document.getElementById('m-lbl').focus(); return; }
  const amt=parseFloat(document.getElementById('m-amt').value)||0;
  const note=document.getElementById('m-note').value.trim();
  if(modalState.mode==='add'){ SECTIONS.find(s=>s.id===modalState.secId).rows.push({id:'u'+Date.now(),label:lbl,val:amt,note,fixed:false}); }
  else { const row=SECTIONS.find(s=>s.id===modalState.secId).rows.find(r=>r.id===modalState.rowId); row.label=lbl; row.val=amt; row.note=note; }
  closeModal(); renderBudget();
}
document.getElementById('overlay').addEventListener('click',e=>{ if(e.target===e.currentTarget) closeModal(); });



// ══════════════════════════════════════════
// NAVIGATION TABS
// ══════════════════════════════════════════
function switchTab(name, btn) {
  document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b=>{b.classList.remove('active');b.classList.remove('green');b.classList.remove('purple');});
  document.getElementById('tab-'+name).classList.add('active');
  btn.classList.add('active');
  if (name==='budget') btn.classList.add('green');
  if (name==='echeancier') btn.classList.add('purple');
}


// ══════════════════════════════════════════
// EXPORT PDF
// ══════════════════════════════════════════
async function exportPDF(tabId, btn) {
  const origHTML = btn.innerHTML;
  btn.innerHTML = '⏳ Génération en cours…';
  btn.disabled = true;

  const tab = document.getElementById('tab-' + tabId);
  const wasHidden = !tab.classList.contains('active');

  // Si l'onglet n'est pas actif, on le rend visible hors écran le temps du rendu
  if (wasHidden) {
    tab.style.cssText = 'display:block!important;position:fixed;top:0;left:-9999px;width:520px;z-index:-1;pointer-events:none';
  }

  // Déplie toutes les sections pour qu'elles apparaissent dans le PDF
  const bodies = tab.querySelectorAll('.sec-body');
  const savedHeights = [...bodies].map(b => b.style.maxHeight);
  bodies.forEach(b => { b.style.maxHeight = b.scrollHeight + 9999 + 'px'; });

  // Attend que le layout se stabilise
  await new Promise(r => setTimeout(r, 200));

  try {
    const canvas = await html2canvas(tab, {
      backgroundColor: '#0d1117',
      scale: 2,
      useCORS: true,
      logging: false,
      scrollX: 0,
      scrollY: 0,
      windowWidth: tab.scrollWidth,
      width: tab.scrollWidth,
      height: tab.scrollHeight
    });

    const { jsPDF } = window.jspdf;
    const imgData = canvas.toDataURL('image/png');

    // Dimensions : largeur A4 fixe, hauteur proportionnelle (page unique longue)
    const pdfW = 210;
    const pdfH = Math.round((canvas.height / canvas.width) * pdfW);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [pdfW, pdfH]
    });

    pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);

    const now = new Date();
    const stamp = now.toISOString().slice(0,10);
    const fileName = tabId === 'prets'
      ? 'taux-prets_' + stamp + '.pdf'
      : 'budget-familial_' + stamp + '.pdf';

    pdf.save(fileName);

  } catch (err) {
    alert('Erreur lors de la génération PDF : ' + err.message);
  } finally {
    if (wasHidden) {
      tab.style.cssText = '';
    }
    bodies.forEach((b, i) => { b.style.maxHeight = savedHeights[i]; });
    btn.innerHTML = origHTML;
    btn.disabled = false;
  }
}

// ══════════════════════════════════════════
// ONGLET 3 — ÉCHÉANCIER DE REMBOURSEMENT
// (indépendant de l'onglet 1 "Taux & Prêts")
// ══════════════════════════════════════════
let remb = [
  {id:1, label:"Prêt bancaire", montant:230000, duree:20, taux:3.5, checked:[], avenants:[], differe:false, assuranceTaux:0},
  {id:2, label:"Prêt familial", montant:60000, duree:15, taux:0, checked:[], avenants:[], differe:false, assuranceTaux:0},
  {id:3, label:"PTZ", montant:90000, duree:20, taux:0, checked:[], avenants:[], differe:false, assuranceTaux:0}
];
let nextRembId = 4;
let dureeConstructionMois = 0; // repère visuel global (mois) pour teinter la phase différé dans le tableau d'amortissement
let projetStartDate = ''; // date ISO (YYYY-MM-DD) de la 1ère échéance — ancre calendaire pour tous les prêts et avenants

function updateProjetStartDate(value) {
  projetStartDate = value || '';
  renderAmortTable();
  showSaveStatus('✓ Date de démarrage mise à jour (pense à sauvegarder 💾)', false);
}

// ══════════════════════════════════════════
// UTILITAIRES DE DATE (ancrage calendaire réel du projet)
// ══════════════════════════════════════════
// Ajoute `n` mois à une date ISO (YYYY-MM-DD) et renvoie un objet Date.
// Les "mois" du prêt sont ancrés sur le jour de démarrage du projet (pas
// forcément le 1er du mois calendaire) : le mois i couvre exactement
// [addMonthsDate(start,i), addMonthsDate(start,i+1)).
function addMonthsDate(dateISO, n) {
  const d = new Date(dateISO + 'T00:00:00');
  d.setMonth(d.getMonth() + n);
  return d;
}
// Nombre de jours entiers entre deux objets Date (d2 - d1)
function daysBetweenDates(d1, d2) {
  return Math.round((d2.getTime() - d1.getTime()) / 86400000);
}
// Index de mois (0-based) du prêt dans lequel tombe une date réelle, par
// rapport à la date de démarrage du projet.
function computeAvenantMonthIndex(startISO, dateISO) {
  if (!startISO || !dateISO) return 0;
  const start = new Date(startISO + 'T00:00:00');
  const d = new Date(dateISO + 'T00:00:00');
  let months = (d.getFullYear() - start.getFullYear()) * 12 + (d.getMonth() - start.getMonth());
  if (d.getDate() < start.getDate()) months -= 1; // le mois n'est pas encore entièrement écoulé
  return Math.max(0, months);
}
// Formate une date ISO en JJ/MM/AAAA pour l'affichage
function isoLocal(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function r2(x) { return Math.round((x + 1e-9) * 100) / 100; } // arrondi au centime, comme la banque
// Mois d'effet d'un avenant. Pour la fin de différé, un différé réglementaire minimum propre au prêt
// (ex. PTZ : 60 mois) reste prioritaire sur la date commune de fin de différé.
function avenantMonthIndex(loan, av) {
  let m = (av.dateISO && projetStartDate) ? computeAvenantMonthIndex(projetStartDate, av.dateISO) : (av.atMonth || 0);
  if (av.type === 'debut_capital') m = Math.max(m, parseInt(loan.differeRegMois) || 0);
  return m;
}
function formatDateFR(dateISO) {
  if (!dateISO) return '';
  const d = new Date(dateISO + 'T00:00:00');
  return d.toLocaleDateString('fr-FR');
}

function toggleGsheetSection() {
  const el = document.getElementById('gsheet-collapsible');
  const btn = document.getElementById('gsheet-toggle-btn');
  if (!el) return;
  const isOpen = el.classList.toggle('open');
  if (btn) btn.textContent = isOpen ? '▾' : '▸';
}

function updateDureeConstruction(value) {
  dureeConstructionMois = parseInt(value) || 0;
  renderAmortTable();
}

// ══════════════════════════════════════════
// FIN DE DIFFÉRÉ (action globale) : bascule en un seul geste tous les prêts
// actuellement "avec différé" de la phase "frais intercalaires" vers le
// remboursement du capital, à une date unique — plutôt que d'avoir à ajouter
// un avenant "fin de différé" prêt par prêt. Un seul avenant debut_capital
// par prêt est maintenu (les éventuels doublons précédents sont remplacés).
// ══════════════════════════════════════════
function loansEnDiffere() {
  return remb.filter(l => { ensureAvenants(l); return l.differe; });
}

function disbWarn(l) {
  if (!l.table) return '';
  const d = (l.avenants || []).filter(a => a.type === 'deblocage').reduce((x, a) => x + (parseFloat(a.montant) || 0), 0);
  const reste = (parseFloat(l.montant) || 0) - d;
  return reste > 0.5 ? ' <span style="color:#f77a6a">⚠️ ' + eurP(reste) + ' pas encore débloqués</span>' : '';
}
function openFinDiffereModal() {
  const desc = document.getElementById('fin-differe-desc');
  const affected = document.getElementById('fin-differe-affected');
  const dateInput = document.getElementById('fin-differe-date');
  const warn = document.getElementById('fin-differe-warning');
  const submitBtn = document.getElementById('fin-differe-submit');
  warn.style.display = 'none';

  const loans = loansEnDiffere();
  if (!loans.length) {
    desc.textContent = 'Aucun prêt n\'est actuellement marqué "🏗️ Prêt avec différé (construction)". Coche cette case sur un prêt pour pouvoir déclarer la fin de son différé.';
    affected.style.display = 'none';
    dateInput.style.display = 'none';
    submitBtn.style.display = 'none';
  } else {
    desc.textContent = loans.some(l => l.table)
      ? 'À partir de cette date, chaque prêt ci-dessous passe en amortissement : son échéancier est simplement décalé (la phase de différé, 36 mois max, est raccourcie et le prêt se termine plus tôt). À ne déclarer qu\'une fois tous les fonds débloqués.'
      : 'À partir de cette date, le remboursement du capital démarre pour chaque prêt ci-dessous (à la place des frais intercalaires). Une durée d\'amortissement identique à la durée totale du prêt s\'applique ensuite normalement.';
    affected.style.display = '';
    affected.innerHTML = loans.map(l => {
      const already = (l.avenants || []).find(a => a.type === 'debut_capital');
      return '🏗️ ' + esc(l.label || 'Prêt') + (already ? ' <span style="color:#8b949e">(déjà déclarée au ' + formatDateFR(already.dateISO) + ' — sera remplacée)</span>' : '') +
        (l.differeRegMois > 0 ? ' <span style="color:#8b949e">(amortissement au plus tôt au mois ' + l.differeRegMois + ')</span>' : '') +
        (isDiffereFixe(l) ? ' <span style="color:#8b949e">(+ ' + Math.max(0, tableShape(l).fa - PTZ_MISE_A_DISPO_MAX) + ' mois de différé réglementaire après cette date)</span>' : '') + disbWarn(l);
    }).join('<br>');
    dateInput.style.display = '';
    submitBtn.style.display = '';
    let suggested = '';
    const existing = loans.map(l => (l.avenants || []).find(a => a.type === 'debut_capital')).find(Boolean);
    if (existing) {
      suggested = existing.dateISO;
    } else if (projetStartDate) {
      const capMonths = dureeConstructionMois > 0 ? dureeConstructionMois : 36;
      suggested = isoLocal(addMonthsDate(projetStartDate, capMonths));
    }
    dateInput.value = suggested;
    checkFinDiffereDate();
  }
  document.getElementById('fin-differe-modal').classList.add('show');
}

function checkFinDiffereDate() {
  const dateISO = document.getElementById('fin-differe-date').value;
  const warn = document.getElementById('fin-differe-warning');
  if (!dateISO || !projetStartDate) { warn.style.display = 'none'; return; }
  const capMonths = dureeConstructionMois > 0 ? dureeConstructionMois : 36;
  const maxDate = addMonthsDate(projetStartDate, capMonths);
  const chosen = new Date(dateISO + 'T00:00:00');
  if (chosen > maxDate) {
    warn.textContent = '⚠️ Cette date dépasse le différé maximum autorisé (' + capMonths + ' mois, soit jusqu\'au ' + formatDateFR(isoLocal(maxDate)) + '). Tu peux continuer si ta banque te l\'a exceptionnellement accordé.';
    warn.style.display = '';
  } else {
    warn.style.display = 'none';
  }
}

function closeFinDiffereModal() {
  document.getElementById('fin-differe-modal').classList.remove('show');
}

function submitFinDifferre() {
  const dateISO = document.getElementById('fin-differe-date').value;
  if (!dateISO) { alert('Indique une date valide.'); return; }
  const loans = loansEnDiffere();
  loans.forEach((loan, idx) => {
    ensureAvenants(loan);
    // Un seul avenant "debut_capital" par prêt : on retire l'éventuel ancien
    // avant d'ajouter le nouveau, pour éviter les doublons qui décaleraient
    // le calcul (deux transitions au lieu d'une).
    loan.avenants = (loan.avenants || []).filter(a => a.type !== 'debut_capital');
    loan.avenants.push({ id: Date.now() + idx, dateISO, type: 'debut_capital' });
  });
  closeFinDiffereModal();
  renderRemb();
  showSaveStatus('✓ Fin de différé déclarée le ' + formatDateFR(dateISO) + ' pour ' + loans.length + ' prêt(s) (pense à sauvegarder 💾)', false);
}

// États d'une case : 0 = vide (à venir) · 1 = payée · 2 = sautée
// N'AGRANDIT le tableau que si besoin — ne le réduit jamais automatiquement (la
// durée réelle d'un prêt à différé peut dépasser le champ "durée" nominal une
// fois la construction en cours). La réduction volontaire de durée est gérée
// explicitement dans validateRembFields, avec confirmation de l'utilisateur.
function ensureCheckedLength(loan) {
  const n = Math.max(0, Math.round((parseFloat(loan.duree)||0) * 12));
  if (!Array.isArray(loan.checked)) loan.checked = [];
  while (loan.checked.length < n) loan.checked.push(0);
  ensureAvenants(loan);
}

// Compatibilité ascendante : les prêts sauvegardés avant l'ajout des avenants /
// du différé / de l'assurance n'ont pas ces champs.
function ensureAvenants(loan) {
  if (!Array.isArray(loan.avenants)) loan.avenants = [];
  if (typeof loan.differe !== 'boolean') loan.differe = false;
  if (loan.assuranceTaux === undefined || loan.assuranceTaux === null) loan.assuranceTaux = 0;
  if (loan.mode !== 'lineaire' && loan.mode !== 'echeancier') loan.mode = 'lineaire'; // champ hérité, plus utilisé (conservé pour compatibilité silencieuse avec d'anciennes sauvegardes)
  if (!Array.isArray(loan.echeancierRanges)) loan.echeancierRanges = [];
  if (!Array.isArray(loan.assuranceRanges)) loan.assuranceRanges = [];
  if (loan.differeRegMois === undefined || loan.differeRegMois === null) loan.differeRegMois = 0;
}

// Nombre total de mensualités "effectif" d'un prêt, pour les avertissements
// de durée (paliers, réduction de durée...). Pour un prêt SANS différé,
// loan.duree est déjà la durée totale. Pour un prêt AVEC différé, loan.duree
// ne couvre que l'amortissement après la fin du différé — la durée réelle du
// différé est propre à chaque prêt (chantier commun + éventuel différé
// complémentaire lié aux revenus pour un PTZ, par ex.) et n'est connue
// qu'une fois l'avenant "fin de différé" posé sur CE prêt.
function loanEffectiveTotalMonths(loan) {
  const nominal = Math.max(0, Math.round((parseFloat(loan.duree) || 0) * 12));
  if (!loan.differe) return nominal;
  const debut = (loan.avenants || []).find(a => a.type === 'debut_capital');
  if (!debut) return nominal; // pas encore déclaré : le nominal sert de repère provisoire
  return avenantMonthIndex(loan, debut) + nominal;
}

// Migration : d'anciennes sauvegardes stockaient true/false au lieu de 0/1/2
function normalizeRembStates() {
  remb.forEach(loan => {
    if (!Array.isArray(loan.checked)) { loan.checked = []; return; }
    loan.checked = loan.checked.map(v => (v === true || v === 1) ? 1 : (v === 2 ? 2 : 0));
  });
}

function addRemb() {
  remb.push({id: nextRembId++, label: "", montant: "", duree: 20, taux: "", checked: [], avenants: [], differe: false, assuranceTaux: '', mode: 'lineaire', echeancierRanges: [], differeRegMois: 0});
  renderRemb();
}

async function removeRemb(id) {
  if (remb.length > 1) {
    const ok = await customConfirm('Supprimer ce prêt et tout son suivi de remboursement ?', '🗑️ Suppression');
    if (!ok) return;
    remb = remb.filter(l => l.id !== id);
    renderRemb();
  }
}

// Réinitialise le SUIVI (avenants + mensualités cochées) de TOUS les prêts,
// sans toucher aux montants/taux/durées. Action destructive → confirmation.
async function resetEcheancier() {
  if (!remb.length) return;
  const ok = await customConfirm(
    'Cette action va supprimer TOUS les avenants et décocher TOUTES les mensualités (payées/sautées) de TOUS tes prêts dans cet onglet.\n\nLes montants, taux et durées des prêts ne sont PAS touchés.\n\nContinuer ?',
    '♻️ Réinitialiser le suivi'
  );
  if (!ok) return;
  remb.forEach(function(loan) {
    loan.avenants = [];
    if (Array.isArray(loan.checked)) loan.checked = loan.checked.map(function() { return 0; });
  });
  renderRemb();
  showSaveStatus('♻️ Suivi réinitialisé (pense à sauvegarder 💾)', false);
}

function updateRemb(id, field, value) {
  // Utilisé uniquement pour le libellé (mise à jour en direct, sans impact sur le calcul)
  const loan = remb.find(l => l.id === id);
  if (!loan) return;
  loan[field] = value;
}

// Active/désactive le différé, en nettoyant les avenants devenus incompatibles.
// Décocher "différé" fait repartir le capital à 100% dès le mois 1 — si des
// avenants "déblocage" (ou "fin de différé") existent encore, ils s'ajouteraient
// PAR-DESSUS ce capital déjà complet au lieu de le construire progressivement,
// ce qui gonflerait artificiellement la dette. On les retire donc, avec
// confirmation de l'utilisateur avant d'y toucher.
async function toggleDiffere(id, checked) {
  const loan = remb.find(l => l.id === id);
  if (!loan) return;
  ensureAvenants(loan);
  if (!checked) {
    const obsolete = (loan.avenants || []).filter(a => a.type === 'deblocage' || a.type === 'debut_capital');
    if (obsolete.length > 0) {
      const ok = await customConfirm(
        'Décocher "Prêt avec différé" va supprimer ' + obsolete.length +
        ' avenant(s) de déblocage / fin de différé sur ce prêt : ils n\'ont plus de sens sans différé et fausseraient les calculs (capital compté en double) s\'ils restaient.\n\nContinuer quand même ?',
        '⚠️ Avenants incompatibles'
      );
      if (!ok) {
        const cb = document.getElementById('remb-differe-' + id);
        if (cb) cb.checked = true; // annule visuellement le décochage
        return;
      }
      loan.avenants = loan.avenants.filter(a => a.type !== 'deblocage' && a.type !== 'debut_capital');
    }
  }
  loan.differe = checked;
  renderRemb();
  showSaveStatus('✓ Prêt mis à jour (pense à sauvegarder 💾)', false);
}

// ══════════════════════════════════════════
// ÉCHÉANCIER PERSONNALISÉ : paliers de mensualité saisis à la main (surcouche
// optionnelle, jamais un "mode" à part — voir computeAmortSchedule)
// ══════════════════════════════════════════
let echeancierModalState = null; // { loanId, kind:'capital'|'assurance', rows:[{debut,fin,montant}] } — état d'édition temporaire de la modale

function openEcheancierModal(loanId, kind) {
  kind = kind === 'assurance' ? 'assurance' : 'capital';
  const loan = remb.find(l => l.id === loanId);
  if (!loan) return;
  ensureAvenants(loan);
  const field = kind === 'assurance' ? 'assuranceRanges' : 'echeancierRanges';
  echeancierModalState = {
    loanId, kind,
    rows: loan[field].length
      ? loan[field].map(r => ({ debut: String(r.debut), fin: String(r.fin), montant: String(r.montant) }))
      : [{ debut: '1', fin: '', montant: '' }]
  };
  document.getElementById('echeancier-modal-title').textContent = kind === 'assurance' ? '🛡️ Paliers d\'assurance personnalisés' : '📋 Échéancier personnalisé';
  document.getElementById('echeancier-modal-desc').textContent = kind === 'assurance'
    ? 'Définis des paliers de cotisation d\'assurance (au lieu du taux constant) : plage de mois → montant. Ex : mois 1 à 12 → 15€, puis 13 à 300 → 22€.'
    : 'Définis des paliers de mensualité (hors assurance) : plage de mois → montant. Ex : mois 1 à 18 → 400 €, puis 19 à 24 → 135 €. Les intérêts et le capital remboursé sont recalculés automatiquement mois par mois à partir de ces montants.';
  document.getElementById('echeancier-error').textContent = '';
  renderEcheancierRows();
  document.getElementById('echeancier-modal').classList.add('show');
}
function closeEcheancierModal() {
  document.getElementById('echeancier-modal').classList.remove('show');
  echeancierModalState = null;
}
function renderEcheancierRows() {
  const c = document.getElementById('echeancier-rows');
  if (!c || !echeancierModalState) return;
  c.innerHTML = echeancierModalState.rows.map((row, idx) =>
    '<div class="echeancier-row">' +
      '<input class="debut" type="text" inputmode="numeric" placeholder="1" value="' + esc(row.debut) + '" ' +
        'oninput="updateEcheancierRow(' + idx + ',\'debut\',this.value.replace(/[^0-9]/g,\'\'))" />' +
      '<input class="fin" type="text" inputmode="numeric" placeholder="18" value="' + esc(row.fin) + '" ' +
        'oninput="updateEcheancierRow(' + idx + ',\'fin\',this.value.replace(/[^0-9]/g,\'\'))" />' +
      '<input class="montant" type="text" inputmode="decimal" placeholder="400" value="' + esc(row.montant) + '" ' +
        'oninput="updateEcheancierRow(' + idx + ',\'montant\',this.value.replace(/[^0-9.,]/g,\'\'))" />' +
      '<button class="avenant-del" onclick="removeEcheancierRow(' + idx + ')">×</button>' +
    '</div>'
  ).join('');
}
function updateEcheancierRow(idx, field, val) {
  if (!echeancierModalState || !echeancierModalState.rows[idx]) return;
  echeancierModalState.rows[idx][field] = val;
}
function addEcheancierRow() {
  if (!echeancierModalState) return;
  const rows = echeancierModalState.rows;
  const last = rows[rows.length - 1];
  const nextStart = (last && last.fin) ? String(parseInt(last.fin) + 1) : '';
  rows.push({ debut: nextStart, fin: '', montant: '' });
  renderEcheancierRows();
}
function removeEcheancierRow(idx) {
  if (!echeancierModalState) return;
  echeancierModalState.rows.splice(idx, 1);
  renderEcheancierRows();
}
function saveEcheancierModal() {
  if (!echeancierModalState) return;
  const loan = remb.find(l => l.id === echeancierModalState.loanId);
  const errorEl = document.getElementById('echeancier-error');
  if (!loan) return;

  const parsed = echeancierModalState.rows
    .map(r => ({
      debut: parseInt(r.debut) || 0,
      fin: parseInt(r.fin) || 0,
      montant: parseFloat(String(r.montant).replace(',', '.')) || 0
    }))
    .filter(r => r.debut > 0 || r.fin > 0 || r.montant > 0); // ignore les lignes totalement vides

  if (parsed.length) {
    for (const r of parsed) {
      if (r.debut < 1 || r.fin < 1) { errorEl.textContent = '⚠️ Chaque ligne doit avoir un mois de début et de fin.'; return; }
      if (r.fin < r.debut) { errorEl.textContent = '⚠️ Le mois de fin doit être ≥ au mois de début (ligne ' + r.debut + '-' + r.fin + ').'; return; }
      if (r.montant < 0) { errorEl.textContent = '⚠️ Les montants doivent être positifs ou nuls.'; return; }
    }
    parsed.sort((a, b) => a.debut - b.debut);
    for (let i = 1; i < parsed.length; i++) {
      if (parsed[i].debut <= parsed[i - 1].fin) {
        errorEl.textContent = '⚠️ Les plages se chevauchent (' + parsed[i - 1].debut + '-' + parsed[i - 1].fin + ' et ' + parsed[i].debut + '-' + parsed[i].fin + ').';
        return;
      }
    }
  }
  // Une liste vide est valide : ça revient simplement à retirer tous les
  // paliers (le prêt repasse en annuité pure, sans avoir besoin d'un "mode").

  const targetField = echeancierModalState.kind === 'assurance' ? 'assuranceRanges' : 'echeancierRanges';
  loan[targetField] = parsed;
  closeEcheancierModal();
  renderRemb();
  const label = echeancierModalState.kind === 'assurance' ? 'Paliers d\'assurance' : 'Échéancier personnalisé';
  // Avertit si un palier va au-delà de la durée totale EFFECTIVE de ce prêt
  // (différé compris s'il y en a un) : au-delà de cette limite, le palier ne
  // sera jamais appliqué — pas d'erreur silencieuse, on le dit.
  const totalMois = loanEffectiveTotalMonths(loan);
  const maxFin = parsed.length ? Math.max(...parsed.map(r => r.fin)) : 0;
  if (maxFin > totalMois) {
    showSaveStatus(
      '⚠️ ' + label + ' enregistré, mais un palier va jusqu\'au mois ' + maxFin +
      ' alors que la durée totale actuelle du prêt n\'est que de ' + totalMois +
      ' mois — augmente la "Durée (années)" du prêt (ou déclare/ajuste sa fin de différé) puis valide pour que ce palier s\'applique en entier.',
      false
    );
  } else {
    showSaveStatus(parsed.length ? '✓ ' + label + ' enregistré (pense à sauvegarder 💾)' : '✓ Paliers supprimés (pense à sauvegarder 💾)', false);
  }
}

// Valide les modifications de montant / durée / taux, avec protection anti-perte de données
async function validateRembFields(id) {
  const loan = remb.find(l => l.id === id);
  if (!loan) return;
  ensureCheckedLength(loan);

  const montantEl = document.getElementById('remb-montant-' + id);
  const dureeEl   = document.getElementById('remb-duree-' + id);
  const tauxEl    = document.getElementById('remb-taux-' + id);
  const assuranceEl = document.getElementById('remb-assurance-' + id);
  if (!montantEl || !dureeEl || !tauxEl) return;

  const newMontant = montantEl.value.replace(',', '.');
  const newDuree   = parseInt(dureeEl.value) || 0;
  const newTaux    = tauxEl.value.replace(',', '.');
  const newAssurance = assuranceEl ? assuranceEl.value.replace(',', '.') : loan.assuranceTaux;
  const regEl = document.getElementById('remb-diffreg-' + id);
  const newReg = regEl ? (parseInt(regEl.value) || 0) : (parseInt(loan.differeRegMois) || 0);
  // Pour un prêt EN DIFFÉRÉ, newDuree ne couvre que l'amortissement après la
  // fin du différé — il faut rajouter le différé déjà écoulé (via l'avenant
  // "fin de différé" déjà posé, s'il existe) pour obtenir la longueur RÉELLE
  // du prêt, sinon on tronquerait à tort les mensualités cochées de la phase
  // d'amortissement (au-delà du différé) lors d'une simple validation.
  const debutAvenant = (loan.avenants || []).find(a => a.type === 'debut_capital');
  const differeElapsed = (loan.differe && debutAvenant)
    ? avenantMonthIndex({ ...loan, differeRegMois: newReg }, debutAvenant)
    : 0;
  const newN       = differeElapsed + newDuree * 12;
  const oldN       = loan.checked.length;

  if (newN < oldN) {
    const lost = loan.checked.slice(newN).filter(s => s === 1 || s === 2).length;
    if (lost > 0) {
      const ok = await customConfirm(
        'Réduire la durée à ' + newDuree + ' an(s) va supprimer ' + lost +
        ' mensualité(s) déjà cochée(s) (payée(s) ou sautée(s)) au-delà de cette durée.\n\nContinuer quand même ?',
        '⚠️ Réduction de durée'
      );
      if (!ok) return; // annule, on ne touche à rien
    }
  }

  loan.montant = newMontant;
  loan.duree   = newDuree;
  loan.taux    = newTaux;
  loan.assuranceTaux = newAssurance;
  loan.differeRegMois = newReg;
  loan.checked.length = newN; // troncature volontaire, confirmée ci-dessus si besoin
  ensureCheckedLength(loan); // ré-agrandit si newN > longueur actuelle
  renderRemb();
  // Avertit si un palier existant (mensualité ou assurance) dépasse désormais
  // la nouvelle durée totale EFFECTIVE (différé compris s'il y en a un).
  const allRanges = [].concat(loan.echeancierRanges || [], loan.assuranceRanges || []);
  const maxFin = allRanges.length ? Math.max(...allRanges.map(r => r.fin)) : 0;
  const effectiveTotal = loanEffectiveTotalMonths(loan);
  if (maxFin > effectiveTotal) {
    showSaveStatus(
      '✓ Prêt mis à jour — ⚠️ un palier configuré va jusqu\'au mois ' + maxFin +
      ', au-delà de la durée totale actuelle (' + effectiveTotal + ' mois) : il ne s\'appliquera pas en entier.',
      false
    );
  } else {
    showSaveStatus('✓ Prêt mis à jour (pense à sauvegarder 💾)', false);
  }
}

// Calcule l'échéancier mois par mois d'un prêt en tenant compte :
//  - des mensualités sautées (une case "sautée" ne réduit pas le capital, mais le
//    nombre de mensualités restantes diminue, donc les mensualités futures sont
//    recalculées à la hausse — redistribution du capital restant) ;
//  - des avenants (baisse de taux / remboursement anticipé) : au mois où l'avenant
//    prend effet, le taux et/ou le capital sont ajustés, puis soit la durée
//    restante est recalculée pour retomber sur ~la même mensualité qu'avant
//    (mode "duree"), soit elle reste inchangée et c'est la mensualité qui baisse
//    (mode "mensualite").
function computeAmortSchedule(loan) {
  ensureCheckedLength(loan);
  if (loan.table) return computeTableSchedule(loan);
  const SAFETY_MAX = 1200; // 100 ans — garde-fou anti-boucle infinie, jamais atteint en usage normal
  let n = loan.checked.length; // nombre de mensualités visé, utilisé en mode "annuité"/"fixe"
  // atMonth est recalculé dynamiquement à partir de la date réelle de l'avenant
  // et de la date de démarrage du projet, plutôt que stocké figé — ainsi, si la
  // date de démarrage change plus tard, tous les avenants se repositionnent
  // automatiquement. Rétrocompatibilité : un avenant sans dateISO (ancien
  // format "Année X, Mois Y") garde son atMonth déjà calculé à la création.
  const avenants = (loan.avenants || []).map(a => ({ ...a, atMonth: avenantMonthIndex(loan, a) })).sort((a, b) => a.atMonth - b.atMonth);
  // Paliers d'échéancier personnalisé (capital) : simple SURCOUCHE optionnelle,
  // jamais un "mode" à part. Pour chaque mois hors différé, si un palier couvre
  // ce mois, son montant remplace la mensualité calculée par annuité — sinon le
  // calcul normal (annuité / fixe) s'applique. La phase différé (intérêts
  // seuls) est TOUJOURS prioritaire et n'est jamais court-circuitée par un
  // palier, pour que les frais intercalaires restent corrects et jamais
  // comptés comme du capital remboursé.
  const echeancierRanges = (loan.echeancierRanges || []).slice().sort((a, b) => a.debut - b.debut);
  // Paliers d'assurance personnalisés : même principe, mais pour le montant
  // d'assurance (qui autrement est une cotisation constante calculée sur le
  // capital initial).
  const assuranceRanges = (loan.assuranceRanges || []).slice().sort((a, b) => a.debut - b.debut);
  // Pour un prêt avec différé (construction) : le capital réellement dû démarre à 0
  // et n'augmente qu'au fil des avenants "déblocage" — le champ montant représente
  // alors l'enveloppe totale prévue, pas le capital immédiatement dû.
  let capital = loan.differe ? 0 : (parseFloat(loan.montant) || 0);
  // Base fixe pour l'assurance : en pratique bancaire française, l'assurance
  // emprunteur est très majoritairement calculée sur le "capital initial" (le
  // montant total emprunté à la signature), avec une cotisation CONSTANTE tout
  // au long du prêt — contrairement à l'assurance sur "capital restant dû"
  // (dégressive), plus rare et surtout proposée par les assurances externes en
  // délégation. On modélise donc ici le cas standard d'un prêt bancaire.
  const montantTotal = parseFloat(loan.montant) || 0; // enveloppe/montant total contractuel du prêt
  const montantInitialAssurance = montantTotal;
  let t = (parseFloat(loan.taux) || 0) / 100 / 12;
  let ta = (parseFloat(loan.assuranceTaux) || 0) / 100 / 12; // taux d'assurance mensuel
  let avenantIdx = 0;
  let lastMens = 0;
  let lockedPmt = null; // mensualité d'annuité figée à la mise en amortissement (comme la banque : arrondie au centime, dernière échéance = solde)
  // Suivi du "capital restant dû total" affiché dans les récaps : représente
  // montant total emprunté − capital effectivement remboursé (principal payé),
  // SANS jamais être impacté par le fait qu'une partie ne soit pas encore
  // débloquée — contrairement à la variable "capital" ci-dessus qui, elle, ne
  // suit que ce qui a été réellement débloqué (et sert au calcul des intérêts,
  // qui eux ne courent bien sûr que sur les sommes réellement débloquées).
  let capitalRembourseCumule = 0;
  // mode 'interet_seul' : phase différé — on ne paie que les intérêts sur le
  //   capital déjà débloqué, le capital ne se réduit jamais tout seul.
  // mode 'annuite' (par défaut si pas de différé) : mensualité recalculée chaque
  //   mois pour amortir le capital sur les "slots" restants (n - i), sauf si un
  //   palier d'échéancier personnalisé couvre ce mois (auquel cas il prime).
  // mode 'fixe' (avenant "durée réduite/allongée") : mensualité verrouillée à sa
  //   valeur d'avant l'avenant ; seule la toute dernière échéance s'ajuste pour
  //   clôturer pile, exactement comme le ferait une banque.
  let mode = loan.differe ? 'interet_seul' : 'annuite';
  let fixedPayment = 0;
  const rows = [];

  for (let i = 0; i < n && i < SAFETY_MAX; i++) {
    const modeAtStartOfMonth = mode;
    // Bornes calendaires réelles du mois i (ancrées sur le jour de démarrage
    // du projet), utilisées pour le prorata journalier des intérêts pendant
    // la phase différé. Sans date de démarrage renseignée, pas de prorata
    // possible : chaque avenant s'applique alors intégralement dès le 1er
    // jour de son mois (comportement précédent, dégradé mais sûr).
    const monthStartDate = projetStartDate ? addMonthsDate(projetStartDate, i) : null;
    const monthEndDate = projetStartDate ? addMonthsDate(projetStartDate, i + 1) : null;
    const totalDaysInMonth = (monthStartDate && monthEndDate) ? Math.max(1, daysBetweenDates(monthStartDate, monthEndDate)) : 30;
    // Segments {capital, t, days} pour le calcul d'intérêt au prorata en phase
    // différé uniquement (voir plus bas) — un déblocage ou un changement de
    // taux en cours de mois de construction n'impacte les intérêts qu'à
    // partir de son jour exact, pas depuis le 1er du mois.
    const daySegments = [];
    let segCapital = capital, segT = t, segStartDay = 0;

    // Applique tous les avenants qui prennent effet à ce mois précis
    while (avenantIdx < avenants.length && avenants[avenantIdx].atMonth === i) {
      const av = avenants[avenantIdx];
      lockedPmt = null;

      // Découpe le segment d'intérêt au prorata AVANT d'appliquer l'avenant,
      // uniquement si on est en différé avec une date de démarrage connue et
      // une date précise sur l'avenant (sinon repli sur l'ancien comportement
      // "effet dès le 1er jour du mois").
      if (modeAtStartOfMonth === 'interet_seul' && projetStartDate && av.dateISO &&
          (av.type === 'deblocage' || av.type === 'taux' || av.type === 'remb_anticipe')) {
        const avDate = new Date(av.dateISO + 'T00:00:00');
        let dayOffset = daysBetweenDates(monthStartDate, avDate);
        dayOffset = Math.max(0, Math.min(totalDaysInMonth, dayOffset));
        if (dayOffset > segStartDay) {
          daySegments.push({ capital: segCapital, t: segT, days: dayOffset - segStartDay });
          segStartDay = dayOffset;
        }
      }

      if (av.type === 'taux') {
        t = (parseFloat(av.nouveauTaux) || 0) / 100 / 12;
      } else if (av.type === 'remb_anticipe') {
        const montantRembourse = Math.min(parseFloat(av.montant) || 0, capital);
        capital = Math.max(0, capital - montantRembourse);
        capitalRembourseCumule += montantRembourse;
      } else if (av.type === 'deblocage') {
        // Appel de fonds / déblocage d'une enveloppe : augmente le capital dû
        // (mais ne change RIEN au capital restant dû total, qui reste basé sur
        // le montant contractuel dès le départ).
        capital = capital + (parseFloat(av.montant) || 0);
      } else if (av.type === 'debut_capital') {
        // Fin du différé : à partir d'ici on rembourse le capital. loan.duree
        // (années) représente UNIQUEMENT la durée d'AMORTISSEMENT après la fin
        // du différé — la durée du différé elle-même n'est jamais fixe : elle
        // dépend uniquement de la date à laquelle cet avenant est déclaré
        // (variable d'un prêt à l'autre, quelle qu'en soit la raison). Le
        // nombre total de mensualités du prêt devient donc : i (mois déjà
        // écoulés en différé au moment de l'avenant) + duree*12 (amortissement).
        mode = 'annuite';
        n = i + Math.max(1, Math.round((parseFloat(loan.duree) || 0) * 12));
      } else if (av.type === 'assurance') {
        ta = (parseFloat(av.nouvelleAssuranceTaux) || 0) / 100 / 12;
      }

      segCapital = capital; segT = t;

      // Le choix "durée / mensualité" ne concerne que le remb. anticipé et le
      // changement de taux pendant une phase d'amortissement déjà démarrée —
      // jamais un déblocage (toujours intérêts seuls tant qu'on est en différé,
      // durée indéfinie par nature) ni le début de différé / l'assurance.
      if ((av.type === 'remb_anticipe' || av.type === 'taux') && mode !== 'interet_seul') {
        if (av.mode === 'duree' && lastMens > 0.005) {
          // Verrouille la mensualité à sa valeur actuelle : la durée s'ajuste
          // toute seule (le prêt se termine dès que le capital est soldé).
          mode = 'fixe';
          fixedPayment = lastMens;
        } else if (av.mode === 'mensualite' && capital > 0.005) {
          // Retour en mode "annuité" : on ré-étale le capital restant sur un
          // nombre de mensualités équivalent à ce qu'il restait avant l'avenant.
          const target = mode === 'fixe' ? fixedPayment : lastMens;
          if (target > 0.005) {
            let remaining;
            if (t) {
              const ratio = 1 - (t * capital) / target;
              remaining = ratio > 0 ? Math.ceil(-Math.log(ratio) / Math.log(1 + t)) : null;
            } else {
              remaining = Math.ceil(capital / target);
            }
            if (remaining && isFinite(remaining) && remaining > 0) n = i + remaining;
          }
          mode = 'annuite';
        }
      }
      avenantIdx++;
    }
    if ((mode === 'annuite' || mode === 'fixe') && capital <= 0.005) break;
    // Ferme le dernier segment du mois jusqu'à sa fin, si des découpes ont eu lieu.
    if (daySegments.length && totalDaysInMonth > segStartDay) {
      daySegments.push({ capital: segCapital, t: segT, days: totalDaysInMonth - segStartDay });
    }

    let mens, interet, principal, phaseThisMonth;
    const monthNum = i + 1;
    const range = mode !== 'interet_seul' ? echeancierRanges.find(rg => monthNum >= rg.debut && monthNum <= rg.fin) : null;
    if (mode === 'interet_seul') {
      // Différé : toujours prioritaire, jamais remplacé par un palier
      // d'échéancier personnalisé — ce sont de purs frais intercalaires.
      // Si le mois a été découpé (déblocage/taux/remb.anticipé en cours de
      // mois), l'intérêt est calculé au prorata exact du nombre de jours
      // passés dans chaque état plutôt que sur le capital de fin de mois.
      interet = daySegments.length
        ? daySegments.reduce((s, seg) => s + seg.capital * seg.t * (seg.days / totalDaysInMonth), 0)
        : capital * t;
      interet = r2(interet);
      mens = interet; // on ne paie que les intérêts, aucun capital remboursé
      principal = 0;
      phaseThisMonth = 'interet_seul';
    } else if (range) {
      // Palier d'échéancier personnalisé actif ce mois-ci : remplace le calcul
      // d'annuité pour ce mois précis. Intérêts/capital restent décomposés
      // normalement à partir du montant saisi par l'utilisateur.
      const target = parseFloat(range.montant) || 0;
      lockedPmt = null;
      interet = r2(capital * t);
      mens = r2(Math.min(target, capital + interet)); // la dernière échéance ne rembourse jamais plus que le capital + intérêts dus
      principal = mens - interet;
      phaseThisMonth = 'echeancier';
    } else if (mode === 'fixe') {
      interet = r2(capital * t);
      mens = r2(Math.min(fixedPayment, capital + interet)); // seule la dernière échéance peut différer
      principal = mens - interet;
      phaseThisMonth = 'fixe';
    } else {
      const slots = Math.max(0, n - i);
      interet = r2(capital * t);
      if (lockedPmt === null) {
        lockedPmt = r2(t
          ? (slots ? capital * t / (1 - Math.pow(1 + t, -slots)) : capital + interet)
          : (slots ? capital / slots : capital));
      }
      mens = (slots <= 1) ? r2(capital + interet) : r2(Math.min(lockedPmt, capital + interet));
      principal = mens - interet;
      phaseThisMonth = 'annuite';
    }
    principal = r2(principal);
    const state = loan.checked[i] || 0;
    // Assurance : palier personnalisé s'il couvre ce mois, sinon cotisation
    // CONSTANTE sur le capital initial (pratique standard des banques
    // françaises), qu'il reste beaucoup ou peu de capital à rembourser.
    const assuranceRange = assuranceRanges.find(rg => monthNum >= rg.debut && monthNum <= rg.fin);
    const assurance = assuranceRange ? (parseFloat(assuranceRange.montant) || 0) : (montantInitialAssurance * ta);
    rows.push({
      i, state, mens, interet, principal, capitalAvant: capital, assurance, phase: phaseThisMonth,
      capitalRestantTotal: r2(Math.max(0, montantTotal - capitalRembourseCumule))
    });
    lastMens = mens;
    if (state === 2) {
      // Mensualité sautée : le capital n'est pas remboursé CE mois-ci, mais les
      // intérêts de la période continuent de courir et sont reportés (capitalisés)
      // sur le capital restant dû — comme le ferait une banque pour un report
      // d'échéance réel. Rien n'est donc "perdu" ou artificiellement effacé.
      capital = r2(capital + interet);
      lockedPmt = null; // échéance sautée : la mensualité est recalculée sur les mois restants
    } else {
      // state === 1 (payée) ou 0 (à venir, pas encore échue) : le capital suit
      // l'échéancier projeté normalement (principal = 0 en phase différé, donc
      // le capital reste stable tant qu'aucun déblocage n'intervient).
      capital = r2(Math.max(0, capital - principal));
      capitalRembourseCumule += Math.max(0, principal);
    }
  }
  rows.capitalFinal = capital; // capital restant dû (disbursement) après la dernière ligne calculée
  rows.capitalFinalTotal = Math.max(0, montantTotal - capitalRembourseCumule); // capital restant dû total (vision contractuelle)
  return rows;
}

// ══════════════════════════════════════════
// AVENANTS (renégociation de taux / remboursement anticipé)
// ══════════════════════════════════════════
function describeAvenant(av) { const s = describeAvenantBase(av); return av.previsionnel ? '🗓️ (prévisionnel) ' + s : s; }
function describeAvenantBase(av) {
  // Rétrocompatibilité : anciens avenants "Année X, Mois Y" sans date réelle
  const when = av.dateISO ? formatDateFR(av.dateISO) : ('Année ' + av.annee + ', mois ' + av.moisDansAnnee);
  const modeLabel = av.mode === 'duree' ? 'mensualité ~stable, durée ajustée' : 'durée identique, mensualité ajustée';
  if (av.type === 'remb_anticipe') {
    return when + ' — 💰 Remb. anticipé de ' + eurP(av.montant) + ' (' + modeLabel + ')';
  }
  if (av.type === 'deblocage') {
    return when + ' — 🏗️ Déblocage de ' + eurP(av.montant) + ' (' + modeLabel + ')';
  }
  if (av.type === 'debut_capital') {
    return when + ' — 🔑 Fin de différé : début du remboursement du capital';
  }
  if (av.type === 'assurance') {
    return when + ' — 🛡️ Nouveau taux d\'assurance : ' + av.nouvelleAssuranceTaux + '%/an';
  }
  return when + ' — 📉 Nouveau taux : ' + av.nouveauTaux + '% (' + modeLabel + ')';
}

let avenantModalLoanId = null;
let avenantModalEditId = null; // null = création, sinon id de l'avenant en cours d'édition
function openAvenantModal(loanId, avenantId) {
  avenantModalLoanId = loanId;
  avenantModalEditId = avenantId || null;
  const loan = remb.find(l => l.id === loanId);
  const editing = avenantModalEditId != null && loan ? (loan.avenants || []).find(a => a.id === avenantModalEditId) : null;

  document.getElementById('avenant-modal-title').textContent = editing ? '✏️ Modifier l\'avenant' : '📝 Nouvel avenant';
  document.getElementById('avenant-submit-btn').textContent = editing ? '✅ Enregistrer les modifications' : '✅ Ajouter l\'avenant';
  document.getElementById('avenant-date').value = editing ? (editing.dateISO || '') : '';
  document.getElementById('avenant-type').value = editing ? editing.type : 'remb_anticipe';
  document.getElementById('avenant-montant').value = editing ? (editing.montant || '') : '';
  document.getElementById('avenant-taux').value = editing ? (editing.nouveauTaux != null ? editing.nouveauTaux : '') : '';
  document.getElementById('avenant-assurance').value = editing ? (editing.nouvelleAssuranceTaux != null ? editing.nouvelleAssuranceTaux : '') : '';
  document.getElementById('avenant-mode').value = editing ? (editing.mode || 'duree') : 'duree';

  const hint = document.getElementById('avenant-date-hint');
  if (!projetStartDate) {
    hint.textContent = '⚠️ Aucune date de démarrage du projet définie en haut de l\'onglet : le calcul restera possible mais sans prorata journalier précis.';
    hint.style.display = '';
  } else {
    hint.style.display = 'none';
  }

  const isT = !!(loan && loan.table);
  if (isT) { document.getElementById('avenant-type').value = 'deblocage'; document.getElementById('avenant-modal-title').textContent = editing ? '✏️ Modifier le déblocage' : '🏗️ Nouveau déblocage'; }
  document.getElementById('avenant-type').style.display = isT ? 'none' : '';
  document.getElementById('avenant-type-label').style.display = isT ? 'none' : '';
  toggleAvenantTypeFields();
  document.getElementById('avenant-modal').classList.add('show');
}
function closeAvenantModal() {
  document.getElementById('avenant-modal').classList.remove('show');
  avenantModalLoanId = null;
  avenantModalEditId = null;
}
function toggleAvenantTypeFields() {
  const type = document.getElementById('avenant-type').value;
  document.getElementById('avenant-field-montant').style.display = (type === 'remb_anticipe' || type === 'deblocage') ? '' : 'none';
  document.getElementById('avenant-field-taux').style.display = type === 'taux' ? '' : 'none';
  document.getElementById('avenant-field-assurance').style.display = type === 'assurance' ? '' : 'none';
  // Le choix "durée / mensualité" n'a de sens que pour un remb. anticipé ou un
  // changement de taux pendant une phase d'amortissement — pas pour un
  // déblocage (toujours intérêts seuls tant que le différé n'est pas terminé)
  // ni pour la fin de différé / le changement d'assurance.
  document.getElementById('avenant-field-mode').style.display = (type === 'remb_anticipe' || type === 'taux') ? '' : 'none';

  const hint = document.getElementById('avenant-deblocage-hint');
  if (type === 'deblocage' && avenantModalLoanId != null) {
    const loan = remb.find(l => l.id === avenantModalLoanId);
    if (loan) {
      const dejaDebloque = (loan.avenants || [])
        .filter(a => a.type === 'deblocage' && a.id !== avenantModalEditId) // exclut l'avenant en cours d'édition de son propre total
        .reduce((s, a) => s + (parseFloat(a.montant) || 0), 0);
      const enveloppe = parseFloat(loan.montant) || 0;
      hint.textContent = 'Déjà débloqué (hors cet avenant) : ' + eurP(dejaDebloque) + ' / ' + eurP(enveloppe);
      hint.style.display = '';
    }
  } else if (hint) {
    hint.style.display = 'none';
  }
}
function submitAvenant() {
  const loan = remb.find(l => l.id === avenantModalLoanId);
  if (!loan) return;
  ensureAvenants(loan);

  const dateISO = document.getElementById('avenant-date').value;
  if (!dateISO) { alert('Indique une date valide.'); return; }

  const type = document.getElementById('avenant-type').value;
  const mode = document.getElementById('avenant-mode').value;
  const editingId = avenantModalEditId;

  const avenant = { id: editingId != null ? editingId : Date.now(), dateISO, type };
  if (type === 'remb_anticipe') {
    const montant = parseFloat(document.getElementById('avenant-montant').value.replace(',', '.'));
    if (!montant || montant <= 0) { alert('Indique un montant valide.'); return; }
    avenant.montant = montant;
    avenant.mode = mode;
  } else if (type === 'deblocage') {
    const montant = parseFloat(document.getElementById('avenant-montant').value.replace(',', '.'));
    if (!montant || montant <= 0) { alert('Indique un montant valide.'); return; }
    // Garde-fou : impossible de débloquer plus que l'enveloppe totale du prêt
    // (l'avenant en cours d'édition ne compte pas dans son propre total déjà débloqué).
    const enveloppe = parseFloat(loan.montant) || 0;
    const dejaDebloque = (loan.avenants || [])
      .filter(a => a.type === 'deblocage' && a.id !== editingId)
      .reduce((s, a) => s + (parseFloat(a.montant) || 0), 0);
    if (enveloppe > 0 && dejaDebloque + montant > enveloppe + 0.5) {
      alert(
        'Ce déblocage dépasserait l\'enveloppe totale du prêt.\n\n' +
        'Déjà débloqué (hors cet avenant) : ' + eurP(dejaDebloque) + ' / ' + eurP(enveloppe) + '\n' +
        'Il reste au maximum ' + eurP(Math.max(0, enveloppe - dejaDebloque)) + ' à débloquer.'
      );
      return;
    }
    avenant.montant = montant;
  } else if (type === 'taux') {
    const nouveauTaux = parseFloat(document.getElementById('avenant-taux').value.replace(',', '.'));
    if (isNaN(nouveauTaux) || nouveauTaux < 0) { alert('Indique un nouveau taux valide.'); return; }
    avenant.nouveauTaux = nouveauTaux;
    avenant.mode = mode;
  } else if (type === 'assurance') {
    const nouvelleAssuranceTaux = parseFloat(document.getElementById('avenant-assurance').value.replace(',', '.'));
    if (isNaN(nouvelleAssuranceTaux) || nouvelleAssuranceTaux < 0) { alert('Indique un taux d\'assurance valide.'); return; }
    avenant.nouvelleAssuranceTaux = nouvelleAssuranceTaux;
  }
  // type === 'debut_capital' : rien d'autre à saisir, juste la date de bascule

  if (editingId != null) {
    const i = loan.avenants.findIndex(a => a.id === editingId);
    if (i >= 0) loan.avenants[i] = avenant; else loan.avenants.push(avenant);
  } else {
    loan.avenants.push(avenant);
  }
  closeAvenantModal();
  renderRemb();
  showSaveStatus(editingId != null ? '✓ Avenant modifié (pense à sauvegarder 💾)' : '✓ Avenant ajouté (pense à sauvegarder 💾)', false);
}
async function deleteAvenant(loanId, avenantId) {
  const loan = remb.find(l => l.id === loanId);
  if (!loan) return;
  const ok = await customConfirm('Supprimer cet avenant ? Les mensualités déjà cochées ne sont pas affectées.', '🗑️ Suppression');
  if (!ok) return;
  loan.avenants = (loan.avenants || []).filter(a => a.id !== avenantId);
  renderRemb();
  showSaveStatus('✓ Avenant supprimé (pense à sauvegarder 💾)', false);
}
function toggleAvenantHistory(loanId) {
  const el = document.getElementById('avenant-history-' + loanId);
  const btn = document.getElementById('avenant-toggle-' + loanId);
  if (!el) return;
  const isOpen = el.classList.toggle('open');
  if (btn) btn.textContent = (isOpen ? '▾' : '▸') + ' Historique des avenants (' + (el.dataset.count || '0') + ')';
}

function cycleMonth(id, idx) {
  const loan = remb.find(l => l.id === id);
  if (!loan) return;
  ensureCheckedLength(loan);
  const cur = loan.checked[idx] || 0;
  loan.checked[idx] = (cur + 1) % 3;
  const cell = document.getElementById('amort-cell-' + id + '-' + idx);
  if (cell) {
    cell.classList.remove('paid', 'skip');
    if (loan.checked[idx] === 1) cell.classList.add('paid');
    else if (loan.checked[idx] === 2) cell.classList.add('skip');
  }
  refreshRembSummary(loan);
  renderGlobalSummary();
}

function eurP(n) { return new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:2}).format(n).replace(/\s/g, ' '); }

// Source unique de vérité pour les stats d'un prêt : réutilisée par la carte du prêt ET le résumé global
function getLoanStats(loan) {
  const rows = computeAmortSchedule(loan);
  let paye = 0, interetPaye = 0, capitalPaye = 0, restant = 0, interetRestant = 0, sautees = 0, traitees = 0;
  let assurancePayee = 0, assuranceRestante = 0, fraisIntercalairesPayes = 0, totalCredit = 0, traiteesGlobal = 0;
  let mensActuelle = null, assuranceActuelle = null, phaseActuelle = null, capitalRestantDu = null;
  let capActuel = 0, interetActuel = 0, assuranceDiffPayee = 0, fraisRestants = 0;
  rows.forEach(r => {
    const isConstruction = r.phase === 'interet_seul'; // frais intercalaires : ne compte pas dans le suivi du crédit
    if (!isConstruction) totalCredit++; // dénominateur "mensualités traitées" : uniquement le vrai remboursement du crédit
    if (r.state === 1) {
      paye += r.mens;
      assurancePayee += r.assurance || 0;
      traiteesGlobal++;
      if (isConstruction) {
        fraisIntercalairesPayes += r.mens; // intérêts intercalaires seuls (l'assurance est comptée à part)
        assuranceDiffPayee += r.assurance || 0;
      } else {
        interetPaye += r.interet;
        capitalPaye += Math.max(0, r.principal);
        traitees++;
      }
    } else if (r.state === 2) {
      sautees++;
      traiteesGlobal++;
      if (!isConstruction) { traitees++; interetRestant += r.interet; /* intérêt reporté : reste dû, capitalisé sur le capital, mais toujours du crédit */ }
    } else {
      assuranceRestante += r.assurance || 0;
      if (!isConstruction) { restant += r.mens; interetRestant += r.interet; } else { fraisRestants += r.mens; }
      // Mensualité (et assurance, et phase, et capital dû) de la PROCHAINE
      // échéance non traitée (pas la dernière) : une seule notion de "mensualité
      // actuelle" qui évolue au fil des avenants et des cases cochées — plus de
      // distinction "initiale / majorée / réduite".
      if (mensActuelle === null) { mensActuelle = r.mens; assuranceActuelle = r.assurance || 0; phaseActuelle = r.phase; capitalRestantDu = r.capitalRestantTotal; capActuel = r.principal; interetActuel = r.interet; }
    }
  });
  if (mensActuelle === null) mensActuelle = rows.length ? rows[rows.length - 1].mens : 0; // tout est traité : garde la dernière valeur connue
  if (assuranceActuelle === null) assuranceActuelle = 0; // aucune échéance à venir : capital nul ou prêt soldé, donc assurance nulle aussi
  if (phaseActuelle === null) phaseActuelle = rows.length ? rows[rows.length - 1].phase : (loan.differe ? 'interet_seul' : 'annuite');
  // Capital réellement dû : le capital ne se réduit QUE quand du principal est
  // effectivement remboursé (jamais en payant des intérêts seuls / frais
  // intercalaires). S'il ne reste plus aucune échéance non traitée, on prend le
  // capital final du tableau (0€ si le prêt est intégralement amorti, ou le
  // capital tel qu'il est resté si le prêt est toujours en différé).
  if (capitalRestantDu === null) capitalRestantDu = rows.capitalFinalTotal != null ? rows.capitalFinalTotal : 0;
  const mensActuelleTotale = mensActuelle + assuranceActuelle; // banque + assurance, utilisé uniquement pour le total global
  const isOngoing = rows.length > 0 && traiteesGlobal < rows.length; // encore des mensualités à venir, TOUTES phases confondues (différé inclus)
  const enDiffere = phaseActuelle === 'interet_seul'; // actuellement en phase "intérêts seuls" (construction)
  // Montant déjà débloqué sur l'enveloppe totale (prêts à différé uniquement) :
  // ne compte QUE les déblocages dont la date réelle est déjà passée — un
  // avenant créé à l'avance avec une date de déblocage future ne doit pas
  // gonfler ce total tant que cette date n'est pas atteinte.
  const todayISO = isoLocal(new Date());
  const dejaDebloque = (loan.avenants || [])
    .filter(a => a.type === 'deblocage' && (!a.dateISO || a.dateISO <= todayISO))
    .reduce((s, a) => s + (parseFloat(a.montant) || 0), 0);
  const debloqueTotal = (loan.avenants || []).filter(a => a.type === 'deblocage').reduce((x, a) => x + (parseFloat(a.montant) || 0), 0);
  return {
    rows, mensActuelle, isOngoing, paye, interetPaye, capitalPaye,
    restant, interetRestant, sautees, traitees, assurancePayee, assuranceRestante, assuranceActuelle,
    mensActuelleTotale, enDiffere, capitalRestantDu, dejaDebloque, debloqueTotal, deblocageAVenir: Math.max(0, debloqueTotal - dejaDebloque), fraisIntercalairesPayes, assuranceDiffPayee, fraisIntercalairesRestants: fraisRestants, capActuel, interetActuel, totalCredit
  };
}

// ── Décomposition d'un montant : TOUJOURS dans cet ordre (Capital, Intérêt,
// Frais intercalaires, Assurance), partout dans l'app. ──
const BREAKDOWN = [['cap', 'capital'], ['int', 'intérêts'], ['inter', 'frais intercalaires'], ['ass', 'assurance']];
function emptyCompo() { return { cap: 0, int: 0, inter: 0, ass: 0 }; }
function sumCompo(c) { return c.cap + c.int + c.inter + c.ass; }
function addCompo(a, b) { return { cap: a.cap + b.cap, int: a.int + b.int, inter: a.inter + b.inter, ass: a.ass + b.ass }; }
// Mensualité actuelle (prochaine échéance non traitée)
function compoOf(st) { return { cap: st.capActuel, inter: st.enDiffere ? st.interetActuel : 0, int: st.enDiffere ? 0 : st.interetActuel, ass: st.assuranceActuelle }; }
// Déjà payé
function paidOf(st) { return { cap: st.capitalPaye, int: st.interetPaye, inter: st.fraisIntercalairesPayes, ass: st.assurancePayee }; }
// Reste à payer (capital restant dû + intérêts + frais intercalaires + assurance à venir)
function restOf(st) { return { cap: st.capitalRestantDu, int: st.interetRestant, inter: st.fraisIntercalairesRestants, ass: st.assuranceRestante }; }
function compoHtml(c) {
  return BREAKDOWN.map(x => '<span class="mini-note" style="color:#ff6b6b">dont ' + x[1] + ' : ' + eurP(c[x[0]]) + '</span>').join('');
}
function compoRowsHtml(c) {
  return BREAKDOWN.map(x => '<div class="rgs-subrow"><span>dont ' + x[1] + '</span><b>' + eurP(c[x[0]]) + '</b></div>').join('');
}
function refreshRembSummary(loan) {
  const st = getLoanStats(loan);
  const s = document.getElementById('remb-summary-' + loan.id);
  if (!s) return;
  const pctTraitees = st.totalCredit ? Math.round(st.traitees / st.totalCredit * 100) : 0;
  const rest = restOf(st);
  s.innerHTML =
    '<div>Mensualité actuelle<br><b>' + eurP(st.mensActuelleTotale) + '</b>' +
      (st.enDiffere ? '<span class="mini-note" style="color:#4f8ef7">🏗️ Phase différé (intérêts seuls)</span>' : '') + compoHtml(compoOf(st)) + '</div>' +
    '<div>Payé<br><b>' + eurP(st.paye + st.assurancePayee) + '</b>' + compoHtml(paidOf(st)) + '</div>' +
    '<div>Reste à payer<br><b>' + eurP(sumCompo(rest)) + '</b>' + compoHtml(rest) + '</div>' +
    '<div>Mensualités traitées<br><b>' + st.traitees + ' / ' + st.totalCredit + '</b><span class="mini-note">' + pctTraitees + '% du crédit</span></div>' +
    (loan.differe ? '<div>Débloqué<br><b>' + eurP(st.debloqueTotal) + ' / ' + eurP(parseFloat(loan.montant) || 0) + '</b>' +
      (st.deblocageAVenir > 0.005 ? '<span class="mini-note" style="color:#8b949e">dont à venir : ' + eurP(st.deblocageAVenir) + '</span>' : '') + '</div>' : '') +
    (st.sautees ? '<div>Sautées<br><b style="color:#ff9f43">' + st.sautees + '</b></div>' : '');
}

function renderGlobalSummary() {
  let P = emptyCompo(), R = emptyCompo(), M = emptyCompo();
  let paye = 0, mens = 0, totalCredit = 0, doneCount = 0;
  remb.forEach(loan => {
    const st = getLoanStats(loan);
    paye += st.paye + st.assurancePayee;
    P = addCompo(P, paidOf(st));
    R = addCompo(R, restOf(st));
    doneCount += st.traitees; totalCredit += st.totalCredit;
    if (st.isOngoing) { mens += st.mensActuelleTotale; M = addCompo(M, compoOf(st)); }
  });
  setEl('rgs-paye', eurP(paye));
  setEl('rgs-restant', eurP(sumCompo(R)));
  setEl('rgs-mensualite-totale', eurP(mens));
  const pc = document.getElementById('rgs-paye-compo'); if (pc) pc.innerHTML = compoRowsHtml(P);
  const rc = document.getElementById('rgs-restant-compo'); if (rc) rc.innerHTML = compoRowsHtml(R);
  const mc = document.getElementById('rgs-mens-compo'); if (mc) mc.innerHTML = compoRowsHtml(M);
  setEl('rgs-capital', eurP(P.cap)); setEl('rgs-interet', eurP(P.int)); setEl('rgs-interc', eurP(P.inter)); setEl('rgs-assur', eurP(P.ass));
  const base = sumCompo(P);
  [['rgs-bar-capital', P.cap], ['rgs-bar-interet', P.int], ['rgs-bar-interc', P.inter], ['rgs-bar-assur', P.ass]].forEach(([id, v]) => {
    const el = document.getElementById(id); if (el) el.style.width = (base ? v / base * 100 : 0) + '%';
  });
  const pctDone = totalCredit ? Math.round(doneCount / totalCredit * 100) : 0;
  setEl('rgs-progress-label', doneCount + ' / ' + totalCredit + ' mensualités de crédit traitées (' + pctDone + '%)');
  const progBar = document.getElementById('rgs-progress-bar');
  if (progBar) progBar.style.width = pctDone + '%';
}

// Tableau unique groupé par année, une ligne par prêt actif cette année-là
function renderAmortTable() {
  const container = document.getElementById('amort-years');
  if (!container) return;
  container.innerHTML = '';
  // Échéancier complet de chaque prêt (réutilisé pour la longueur ET la phase
  // de chaque mois — différé/construction vs amortissement classique)
  const schedules = new Map();
  remb.forEach(l => schedules.set(l.id, computeAmortSchedule(l)));
  const constructionMonths = Math.max(0, Math.round(dureeConstructionMois || 0));

  // Aide : génère le HTML des cellules d'une ligne de prêt pour 12 colonnes,
  // où colToLoanIdx(c) renvoie l'index de mois du prêt (0-based) correspondant
  // à la colonne c (0-11), ou null si hors plage (avant démarrage / prêt fini).
  function buildCellsHtml(loan, rows, colToLoanIdx) {
    let cells = '';
    for (let c = 0; c < 12; c++) {
      const idx = colToLoanIdx(c);
      if (idx === null || idx < 0 || idx >= rows.length) { cells += '<div class="amort-cell empty-slot"></div>'; continue; }
      const state = loan.checked[idx] || 0;
      const isConstruction = rows[idx].phase === 'interet_seul';
      const cls = (state === 1 ? ' paid' : (state === 2 ? ' skip' : '')) + (isConstruction ? ' construction' : '');
      cells += '<div class="amort-cell' + cls + '" id="amort-cell-' + loan.id + '-' + idx + '" ' +
        'onclick="cycleMonth(' + loan.id + ',' + idx + ')" title="Mois ' + (idx + 1) + (isConstruction ? ' — différé' : '') + '"></div>';
    }
    return cells;
  }

  if (projetStartDate) {
    // ── Grille alignée sur les vrais mois calendaires (Jan-Déc) ──
    const startDate = new Date(projetStartDate + 'T00:00:00');
    const startYear = startDate.getFullYear();
    const startMonthIdx0 = startDate.getMonth(); // 0 = janvier
    const maxLoanMonthIdx = Math.max(0, ...remb.map(l => (schedules.get(l.id).length || 1) - 1));
    const endDate = addMonthsDate(projetStartDate, maxLoanMonthIdx);
    const endYear = endDate.getFullYear();

    for (let Y = startYear; Y <= endYear; Y++) {
      const colToLoanIdx = c => (Y - startYear) * 12 + (c - startMonthIdx0);
      const loansThisYear = remb.filter(loan => {
        const rows = schedules.get(loan.id);
        for (let c = 0; c < 12; c++) { const idx = colToLoanIdx(c); if (idx >= 0 && idx < rows.length) return true; }
        return false;
      });
      if (!loansThisYear.length) continue;
      const yearBlock = document.createElement('div');
      yearBlock.className = 'amort-year-block';
      let rowsHtml = '';
      loansThisYear.forEach(loan => {
        const colorIdx = remb.indexOf(loan);
        const color = COLORS[colorIdx % COLORS.length];
        const rows = schedules.get(loan.id);
        const cells = buildCellsHtml(loan, rows, colToLoanIdx);
        rowsHtml += '<div class="amort-row" style="--accent:' + color + '">' +
          '<div class="amort-row-label">' + esc(loan.label || 'Prêt') + '</div>' +
          '<div class="amort-row-cells">' + cells + '</div></div>';
      });
      yearBlock.innerHTML = '<div class="amort-year-title">ANNÉE ' + (Y - startYear + 1) + ' — ' + Y + '</div>' + rowsHtml;
      container.appendChild(yearBlock);
    }
  } else {
    // ── Repli sans date de démarrage : grille générique "mois 1-12 du prêt" ──
    const maxYears = Math.max(0, ...remb.map(l => Math.ceil((schedules.get(l.id).length || 0) / 12)));
    for (let y = 0; y < maxYears; y++) {
      const loansThisYear = remb.filter(l => y * 12 < (schedules.get(l.id).length || 0));
      if (!loansThisYear.length) continue;
      const yearBlock = document.createElement('div');
      yearBlock.className = 'amort-year-block';
      let rowsHtml = '';
      loansThisYear.forEach(loan => {
        const colorIdx = remb.indexOf(loan);
        const color = COLORS[colorIdx % COLORS.length];
        const rows = schedules.get(loan.id);
        const cells = buildCellsHtml(loan, rows, c => y * 12 + c);
        rowsHtml += '<div class="amort-row" style="--accent:' + color + '">' +
          '<div class="amort-row-label">' + esc(loan.label || 'Prêt') + '</div>' +
          '<div class="amort-row-cells">' + cells + '</div></div>';
      });
      yearBlock.innerHTML = '<div class="amort-year-title">ANNÉE ' + (y + 1) + '</div>' + rowsHtml;
      container.appendChild(yearBlock);
    }
  }
}

// État UI uniquement (jamais sauvegardé / partagé) : id des prêts actuellement
// affichés en mode DÉPLIÉ dans l'onglet Échéancier (vide par défaut → tous
// les prêts démarrent réduits, pour une vue d'ensemble plus lisible).
let expandedLoans = new Set();

function toggleLoanCollapse(id) {
  if (expandedLoans.has(id)) expandedLoans.delete(id); else expandedLoans.add(id);
  renderRemb();
}

// Réordonne la liste des prêts de l'onglet Échéancier (indépendant de l'ordre
// des prêts de l'onglet "Taux & Prêts").
function moveRemb(id, dir) {
  const i = remb.findIndex(l => l.id === id);
  if (dir === 'up' && i > 0) { [remb[i-1], remb[i]] = [remb[i], remb[i-1]]; }
  else if (dir === 'down' && i < remb.length - 1) { [remb[i], remb[i+1]] = [remb[i+1], remb[i]]; }
  renderRemb();
  showSaveStatus('✓ Ordre des prêts mis à jour (pense à sauvegarder 💾)', false);
}

// Résumé compact affiché quand un prêt est réduit : uniquement les infos clés,
// dans l'ordre demandé (mensualité, phase, payé, reste à payer, progression,
// déblocage le cas échéant).
function buildCollapsedSummaryHtml(loan, st) {
  const pct = st.totalCredit ? Math.round(st.traitees / st.totalCredit * 100) : 0;
  const row = (a, b) => '<div class="remb-collapsed-row"><span>' + a + '</span><b>' + b + '</b></div>';
  return row('Mensualité actuelle', eurP(st.mensActuelleTotale)) +
    (st.enDiffere ? '<div class="remb-collapsed-phase">🏗️ Phase différé (intérêts seuls)</div>' : '') +
    '<div class="remb-collapsed-summary">' +
      row('Payé', eurP(st.paye + st.assurancePayee)) + row('Reste à payer', eurP(sumCompo(restOf(st)))) +
      row('Mensualités traitées', st.traitees + ' / ' + st.totalCredit) + row('Progression', pct + '% du crédit') +
      (loan.differe ? row('Débloqué', eurP(st.debloqueTotal) + ' / ' + eurP(parseFloat(loan.montant) || 0)) : '') +
    '</div>';
}

function renderRemb() {
  normalizeRembStates();
  const dgb = document.getElementById('differe-global-block');
  if (dgb) dgb.style.display = remb.some(l => l.differe) ? '' : 'none';
  const c = document.getElementById('remb-list');
  if (!c) return;
  c.innerHTML = '';
  remb.forEach((loan, i) => {
    ensureCheckedLength(loan);
    const color = COLORS[i % COLORS.length];
    const isCollapsed = !expandedLoans.has(loan.id);
    const isFirst = i === 0, isLast = i === remb.length - 1;
    const moveBtnsHtml =
      '<div class="loan-move-btns">' +
        '<button class="btn-move" onclick="moveRemb(' + loan.id + ',\'up\')" ' + (isFirst?'disabled':'') + ' title="Monter">↑</button>' +
        '<button class="btn-move" onclick="moveRemb(' + loan.id + ',\'down\')" ' + (isLast?'disabled':'') + ' title="Descendre">↓</button>' +
      '</div>';
    const collapseBtnHtml = '<button class="btn-collapse" onclick="toggleLoanCollapse(' + loan.id + ')" title="' +
      (isCollapsed ? 'Agrandir' : 'Réduire') + '">' + (isCollapsed ? '▸' : '▾') + '</button>';
    const removeBtnHtml = remb.length > 1 ? '<button class="btn-remove" onclick="removeRemb(' + loan.id + ')">×</button>' : '';
    const actionsHtml = '<div class="loan-header-actions">' + moveBtnsHtml + collapseBtnHtml + removeBtnHtml + '</div>';

    const d = document.createElement('div');
    d.className = 'loan-card';
    d.style.setProperty('--accent', color);

    if (isCollapsed) {
      const st = getLoanStats(loan);
      d.innerHTML =
        '<div class="loan-header">' +
          '<div class="loan-label" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(loan.label || ('Prêt ' + (i+1))) + '</div>' +
          actionsHtml +
        '</div>' +
        buildCollapsedSummaryHtml(loan, st);
      c.appendChild(d);
      return;
    }

    if (loan.table) {
      d.innerHTML = tableLoanCardHtml(loan, i, actionsHtml);
      c.appendChild(d);
      refreshRembSummary(loan);
      return;
    }
    const avenantsSorted = (loan.avenants || []).slice().sort((a, b) => {
      const ka = a.dateISO || ('9999-' + String((a.annee||0)*12+(a.moisDansAnnee||0)).padStart(6,'0'));
      const kb = b.dateISO || ('9999-' + String((b.annee||0)*12+(b.moisDansAnnee||0)).padStart(6,'0'));
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    const avenantsHtml = avenantsSorted.length
      ? avenantsSorted.map(av =>
          '<div class="avenant-item" onclick="openAvenantModal(' + loan.id + ',' + av.id + ')" title="Cliquer pour modifier">' +
            '<span>' + esc(describeAvenant(av)) + '</span>' +
            '<button class="avenant-del" onclick="event.stopPropagation();deleteAvenant(' + loan.id + ',' + av.id + ')">×</button>' +
          '</div>'
        ).join('')
      : '<div class="avenant-empty">Aucun avenant pour ce prêt</div>';
    const hasDebutCapital = (loan.avenants || []).some(a => a.type === 'debut_capital');
    const diffregHtml = loan.differe
      ? '<div class="mode-row"><span class="loan-input-label" style="flex:1">⏳ Différé réglementaire min. (ex. PTZ : 60)</span>' +
        '<div class="input-wrap taux" style="flex:none;width:95px"><input type="text" inputmode="numeric" id="remb-diffreg-' + loan.id + '" value="' + (loan.differeRegMois || 0) + '" oninput="this.value=this.value.replace(/[^0-9]/g,\'\')" /><span class="input-unit">mois</span></div></div>'
      : '';
    const stCard = loan.differe ? getLoanStats(loan) : null;
    const differeInfoHtml = loan.differe
      ? '<div class="differe-card-info">' +
          '<div class="differe-card-row"><span>🏗️ Capital débloqué</span><b>' + eurP(stCard.dejaDebloque) + ' / ' + eurP(parseFloat(loan.montant) || 0) + '</b></div>' +
          '<div class="differe-card-row"><span>Frais intercalaires actuels</span><b>' + eurP(stCard.mensActuelleTotale) + ' /mois</b></div>' +
          (hasDebutCapital
            ? ''
            : '<div class="differe-card-note">Utilise ➕ Avenant → 🏗️ Déblocage pour chaque appel de fonds. Les paliers de mensualité ci-dessous ne s\'appliqueront qu\'une fois la fin du différé déclarée (bouton 🔑 en haut de l\'onglet).</div>') +
        '</div>'
      : '';
    d.innerHTML =
      '<div class="loan-header">' +
        '<input class="loan-label" type="text" placeholder="Prêt ' + (i+1) + '" value="' + esc(loan.label) + '" ' +
          'oninput="updateRemb(' + loan.id + ',\'label\',this.value)" />' +
        actionsHtml +
      '</div>' +
      '<div class="loan-inputs">' +
        '<div class="input-wrap montant">' +
          '<input type="text" inputmode="numeric" id="remb-montant-' + loan.id + '" placeholder="' + (loan.differe ? 'Enveloppe totale' : 'Montant') + '" value="' + loan.montant + '" ' +
            'oninput="this.value=this.value.replace(/[^0-9.,]/g,\'\')" />' +
          '<span class="input-unit">€</span></div>' +
        '<div class="input-wrap taux">' +
          '<input type="text" inputmode="numeric" id="remb-duree-' + loan.id + '" placeholder="Années" value="' + loan.duree + '" ' +
            'oninput="this.value=this.value.replace(/[^0-9]/g,\'\')" />' +
          '<span class="input-unit">ans</span></div>' +
        '<div class="input-wrap taux">' +
          '<input type="text" inputmode="decimal" id="remb-taux-' + loan.id + '" placeholder="Taux" value="' + loan.taux + '" ' +
            'oninput="this.value=this.value.replace(/[^0-9.,]/g,\'\')" />' +
          '<span class="input-unit">%</span></div>' +
      '</div>' +
      '<div class="loan-inputs2">' +
        '<label class="loan-differe-toggle">' +
          '<input type="checkbox" id="remb-differe-' + loan.id + '" ' + (loan.differe ? 'checked' : '') + ' ' +
            'onchange="toggleDiffere(' + loan.id + ', this.checked)" />' +
          '<span>🏗️ Prêt avec différé (construction)</span>' +
        '</label>' +
        '<div class="input-wrap taux">' +
          '<div class="loan-input-label">Assurance</div>' +
          '<input type="text" inputmode="decimal" id="remb-assurance-' + loan.id + '" placeholder="Taux" value="' + loan.assuranceTaux + '" ' +
            'oninput="this.value=this.value.replace(/[^0-9.,]/g,\'\')" />' +
          '<span class="input-unit">%/an</span></div>' +
      '</div>' +
      '<details class="adv-opts"' + ((loan.differe || (loan.echeancierRanges||[]).length || (loan.assuranceRanges||[]).length) ? ' open' : '') + '><summary>⚙️ Options avancées (différé, paliers)</summary>' +
      diffregHtml +
      differeInfoHtml +
      '<div class="mode-row">' +
        '<span class="loan-input-label" style="flex:1">📋 Paliers de mensualité (optionnel)</span>' +
        (loan.differe && !hasDebutCapital
          ? '<span class="loan-input-label" style="color:#556;font-style:italic">indisponible pendant le différé</span>'
          : '<button class="btn-gear" id="remb-mode-gear-' + loan.id + '" onclick="openEcheancierModal(' + loan.id + ',\'capital\')" title="Configurer les paliers">⚙️ ' +
              (loan.echeancierRanges && loan.echeancierRanges.length ? loan.echeancierRanges.length + ' palier' + (loan.echeancierRanges.length>1?'s':'') : 'Configurer') +
            '</button>') +
      '</div>' +
      '<div class="mode-row">' +
        '<span class="loan-input-label" style="flex:1">🛡️ Paliers d\'assurance (optionnel)</span>' +
        '<button class="btn-gear" id="remb-assurance-gear-' + loan.id + '" onclick="openEcheancierModal(' + loan.id + ',\'assurance\')" title="Configurer les paliers d\'assurance">⚙️ ' +
          (loan.assuranceRanges && loan.assuranceRanges.length ? loan.assuranceRanges.length + ' palier' + (loan.assuranceRanges.length>1?'s':'') : 'Configurer') +
        '</button>' +
      '</div>' +
      '</details>' +
      '<button class="btn-validate-remb" onclick="validateRembFields(' + loan.id + ')">✓ Valider les modifications</button>' +
      '<div class="remb-summary-grid" id="remb-summary-' + loan.id + '"></div>' +
      '<div class="avenant-actions">' +
        '<button class="btn-avenant" onclick="openAvenantModal(' + loan.id + ')">➕ Avenant</button>' +
        '<button class="avenant-toggle" onclick="openEcheancierLoanModal(' + loan.id + ')">📊 Échéancier</button>' +
        '<button class="avenant-toggle" id="avenant-toggle-' + loan.id + '" onclick="toggleAvenantHistory(' + loan.id + ')">▸ Historique des avenants (' + avenantsSorted.length + ')</button>' +
      '</div>' +
      '<div class="avenant-history" id="avenant-history-' + loan.id + '" data-count="' + avenantsSorted.length + '">' + avenantsHtml + '</div>';
    c.appendChild(d);
    refreshRembSummary(loan);
  });
  renderAmortTable();
  renderGlobalSummary();
}

// ══════════════════════════════════════════
// ÉCHÉANCIER GLOBAL (vue cumulée de tous les prêts, regroupée par palier de
// mensualité stable — dans l'esprit du tableau "Échéancier" fourni par la banque)
// ══════════════════════════════════════════
function vecEquals(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) { if (Math.abs(a[i] - b[i]) > 0.005) return false; }
  return true;
}

// Calcule, pour chaque mois, la mensualité totale (banque + assurance) de
// chaque prêt, puis regroupe les mois consécutifs où ce vecteur ne change pas
// en "paliers" — exactement ce que montre le tableau échéancier d'une banque.
function computeGlobalEcheancierTable() {
  const schedules = remb.map(loan => ({ loan, rows: computeAmortSchedule(loan) }));
  const maxLen = Math.max(0, ...schedules.map(s => s.rows.length));
  const groups = [];
  for (let i = 0; i < maxLen; i++) {
    const vec = schedules.map(s => {
      const r = s.rows[i];
      return r ? Math.round((r.mens + (r.assurance || 0)) * 100) / 100 : 0;
    });
    const last = groups[groups.length - 1];
    if (last && vecEquals(last.vec, vec)) { last.fin = i + 1; }
    else { groups.push({ debut: i + 1, fin: i + 1, vec }); }
  }
  return { loans: schedules.map(s => s.loan), groups };
}

function openEcheancierGlobalModal() {
  document.getElementById('eg-title').textContent = '📊 Échéancier Global';
  document.getElementById('eg-desc').textContent = 'Vue cumulée de tous tes prêts (mensualité + assurance), regroupée par palier de mensualité stable (comme le tableau échéancier de ta banque).';
  const body = document.getElementById('echeancier-global-body');
  if (!body) return;
  try {
    const { loans: loansArr, groups } = computeGlobalEcheancierTable();
    if (!loansArr.length || !groups.length) {
      body.innerHTML = '<p class="share-modal-desc">Ajoute au moins un prêt dans l\'onglet Échéancier pour voir le tableau cumulé.</p>';
    } else {
      let html = '<div class="eg-table-wrap"><table class="eg-table"><thead><tr>' +
        '<th>Période</th>' +
        loansArr.map(l => '<th>' + esc(l.label || 'Prêt') + '</th>').join('') +
        '<th>Echéances totales</th>' +
        '</tr></thead><tbody>';
      groups.forEach(g => {
        const periode = g.debut === g.fin ? (g.debut + ' mois') : (g.debut + ' à ' + g.fin + ' mois');
        const total = g.vec.reduce((s, v) => s + v, 0);
        // Toujours afficher un montant explicite (0 € inclus) plutôt qu'un tiret :
        // un prêt en différé sans capital encore débloqué (ou à 0%) doit rester
        // clairement visible dans le tableau, pas disparaître visuellement.
        html += '<tr><td>' + periode + '</td>' +
          g.vec.map(v => '<td>' + eurP(v) + '</td>').join('') +
          '<td class="eg-total">' + eurP(total) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      body.innerHTML = html;
    }
  } catch (err) {
    console.warn('Erreur calcul échéancier global :', err);
    body.innerHTML = '<p class="share-modal-desc" style="color:#f77a6a">⚠️ Erreur lors du calcul du tableau : ' + esc(err.message) + '</p>';
  }
  document.getElementById('echeancier-global-modal').classList.add('show');
}
function closeEcheancierGlobalModal() {
  document.getElementById('echeancier-global-modal').classList.remove('show');
}

// ══════════════════════════════════════════
// EXPORT DIAGNOSTIC DE L'ÉCHÉANCIER GLOBAL
// Fichier JSON autonome : paramètres de chaque prêt, tous les avenants (déblocages,
// fin de différé, taux, assurance, remb. anticipés) avec leur date et leur mois d'effet,
// chronologie croisée des dates clés, contrôles de cohérence, échéancier mois par mois
// et tableau par paliers — de quoi diagnostiquer une incohérence sans rien redemander.
// ══════════════════════════════════════════
function buildEcheancierGlobalExport() {
  const r = x => Math.round((parseFloat(x) || 0) * 100) / 100;
  const dateAt = i => projetStartDate ? isoLocal(addMonthsDate(projetStartDate, i)) : null;
  const prets = [], evenements = [], alertesGlobales = [];
  if (!projetStartDate) alertesGlobales.push('Date de démarrage du projet non renseignée : aucune date calendaire calculable, avenants positionnés par mois relatif.');

  remb.forEach(loan => {
    const alertes = [];
    let rows = [], erreur = null;
    try { rows = computeAmortSchedule(loan); } catch (e) { erreur = String((e && e.message) || e); alertes.push('Erreur de calcul : ' + erreur); }
    const montantTotal = r(loan.montant);
    const avs = (loan.avenants || []).map(a => ({ a, m: avenantMonthIndex(loan, a) }))
      .sort((x, y) => (x.m - y.m) || String(x.a.dateISO || '').localeCompare(String(y.a.dateISO || '')));

    let cumul = 0;
    const avenants = avs.map(({ a, m }) => {
      const o = { id: a.id, type: a.type, libelle: describeAvenant(a), date: a.dateISO || null, moisEffet: m + 1, debutPeriode: dateAt(m), previsionnel: !!a.previsionnel };
      if (a.type === 'deblocage') {
        cumul += r(a.montant);
        o.montant = r(a.montant); o.cumulDebloque = r(cumul); o.resteADebloquer = r(montantTotal - cumul);
      } else if (a.type === 'remb_anticipe') { o.montant = r(a.montant); o.mode = a.mode || null; }
      else if (a.type === 'taux') { o.nouveauTaux = a.nouveauTaux; o.mode = a.mode || null; }
      else if (a.type === 'assurance') { o.nouvelleAssuranceTaux = a.nouvelleAssuranceTaux; }
      else if (a.type === 'debut_capital') { o.differeRegMoisPret = parseInt(loan.differeRegMois) || 0; if (loan.table && isDiffereFixe(loan)) o.noteDiffereReglementaire = 'PTZ : remboursement du capital = fin de mise à disposition + ' + Math.max(0, tableShape(loan).fa - PTZ_MISE_A_DISPO_MAX) + ' mois de différé réglementaire'; }
      if (projetStartDate && !a.dateISO) alertes.push('Avenant « ' + describeAvenant(a) + ' » sans date réelle (positionné via atMonth ' + (a.atMonth != null ? a.atMonth : '?') + ').');
      o.brut = a;
      evenements.push({ date: a.dateISO || null, moisEffet: m + 1, pret: loan.label || 'Prêt', type: a.type, detail: describeAvenant(a), previsionnel: !!a.previsionnel });
      return o;
    });

    if (loan.differe && cumul > montantTotal + 0.005) alertes.push('Déblocages cumulés (' + r(cumul) + ' €) supérieurs à l\'enveloppe (' + montantTotal + ' €).');
    if (loan.differe && !avs.some(x => x.a.type === 'debut_capital')) alertes.push('Prêt en différé sans fin de différé déclarée.');

    const nbInteretSeul = rows.filter(x => x.phase === 'interet_seul').length;
    const idxCap = rows.findIndex(x => x.phase !== 'interet_seul');
    const sum = k => r(rows.reduce((s, x) => s + (x[k] || 0), 0));
    const tot = { mensualitesHorsAssurance: sum('mens'), interets: sum('interet'), capital: sum('principal'), assurance: sum('assurance') };
    tot.totalAvecAssurance = r(tot.mensualitesHorsAssurance + tot.assurance);

    if (nbInteretSeul > 0) {
      evenements.push({ date: dateAt(nbInteretSeul), moisEffet: nbInteretSeul + 1, pret: loan.label || 'Prêt', type: 'fin_differe_effective', detail: 'Premier mois avec remboursement de capital (après ' + nbInteretSeul + ' mois de différé)', previsionnel: false });
    }
    if (rows.length) {
      evenements.push({ date: dateAt(rows.length - 1), moisEffet: rows.length, pret: loan.label || 'Prêt', type: 'derniere_echeance', detail: 'Dernière échéance calculée', previsionnel: false });
    }

    const rembourseTotal = r(rows.capitalFinalTotal != null ? montantTotal - rows.capitalFinalTotal : 0);
    prets.push({
      id: loan.id, label: loan.label || 'Prêt',
      parametres: {
        montantContractuel: montantTotal, dureeAns: loan.duree, tauxAnnuelPct: parseFloat(loan.taux) || 0, assuranceTauxAnnuelPct: parseFloat(loan.assuranceTaux) || 0,
        differe: !!loan.differe, differeRegMois: parseInt(loan.differeRegMois) || 0, pretTableauBanque: !!loan.table, differeFixe: loan.table ? isDiffereFixe(loan) : false,
        paliersMensualite: loan.echeancierRanges || [], paliersAssurance: loan.assuranceRanges || []
      },
      synthese: {
        nbEcheances: rows.length, moisDiffereInteretsSeuls: nbInteretSeul,
        premierMoisCapital: idxCap >= 0 ? idxCap + 1 : null, datePremierMoisCapital: idxCap >= 0 ? dateAt(idxCap) : null,
        dateDerniereEcheance: rows.length ? dateAt(rows.length - 1) : null,
        capitalDebloqueCumule: loan.differe ? r(cumul) : montantTotal, resteADebloquer: loan.differe ? r(montantTotal - cumul) : 0,
        capitalRembourseProjete: rembourseTotal, capitalRestantFinalTotal: r(rows.capitalFinalTotal), capitalRestantFinalDebloque: r(rows.capitalFinal),
        totaux: tot,
        echeancesPayees: rows.filter(x => x.state === 1).length, echeancesSautees: rows.filter(x => x.state === 2).length
      },
      alertes,
      avenants,
      echeancier: {
        colonnes: ['n', 'debutPeriode', 'phase', 'etat(0=a venir,1=payee,2=sautee)', 'mensualiteHorsAssurance', 'interets', 'capital', 'assurance', 'capitalDebloquePrisEnCompteCeMois', 'capitalRestantTotal(valeur brute app)'],
        lignes: rows.map(x => [x.i + 1, dateAt(x.i), x.phase, x.state, r(x.mens), r(x.interet), r(x.principal), r(x.assurance), r(x.capitalAvant), r(x.capitalRestantTotal)])
      }
    });
  });

  evenements.sort((a, b) => (a.date === null) - (b.date === null) || String(a.date || '').localeCompare(String(b.date || '')) || a.moisEffet - b.moisEffet);

  let paliers = null;
  try {
    const g = computeGlobalEcheancierTable();
    paliers = {
      prets: g.loans.map(l => l.label || 'Prêt'),
      lignes: g.groups.map(x => ({ debutMois: x.debut, finMois: x.fin, debutPeriode: dateAt(x.debut - 1), finPeriode: dateAt(x.fin - 1), parPret: x.vec, total: r(x.vec.reduce((s, v) => s + v, 0)) }))
    };
  } catch (e) { alertesGlobales.push('Tableau par paliers impossible : ' + ((e && e.message) || e)); }

  return {
    export: 'echeancier-global', exporteLe: new Date().toISOString(),
    projet: { dateDemarrage: projetStartDate || null, dureeConstructionMois: dureeConstructionMois, nombrePrets: remb.length },
    notes: [
      'Mois n = période [debutPeriode, debutPeriode+1 mois[ ancrée sur la date de démarrage du projet.',
      'Mensualité totale d\'un mois = mensualiteHorsAssurance + assurance. En différé : intérêts seuls (frais intercalaires) au prorata des jours sur le capital débloqué.',
      'Assurance : cotisation constante sur le montant contractuel, sauf paliers d\'assurance ou avenant d\'assurance.'
    ],
    alertes: alertesGlobales,
    chronologie: evenements,
    prets, paliersGlobaux: paliers
  };
}

function exportEcheancierGlobal() {
  try {
    const data = buildEcheancierGlobalExport();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'echeancier-global_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showSaveStatus('✓ Export de l\'échéancier global téléchargé', false);
  } catch (err) {
    console.warn('Erreur export échéancier global :', err);
    showSaveStatus('⚠️ Export impossible : ' + err.message, false);
  }
}
async function copyEcheancierGlobalExport() {
  try {
    const txt = JSON.stringify(buildEcheancierGlobalExport());
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(txt);
    else {
      const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    showSaveStatus('✓ Export copié dans le presse-papiers', false);
  } catch (err) {
    showSaveStatus('⚠️ Copie impossible : ' + err.message, false);
  }
}

// ══════════════════════════════════════════
// CONFIRMATION (remplace window.confirm, non fiable dans certains
// contextes d'affichage — retourne toujours une Promise<boolean>)
// ══════════════════════════════════════════
function customConfirm(message, title) {
  return new Promise(resolve => {
    const overlay = document.getElementById('confirm-modal');
    document.getElementById('confirm-modal-title').textContent = title || '⚠️ Confirmation';
    document.getElementById('confirm-modal-msg').textContent = message;
    const okBtn = document.getElementById('confirm-modal-ok');
    const cancelBtn = document.getElementById('confirm-modal-cancel');
    function cleanup(result) {
      overlay.classList.remove('show');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onOverlay);
      resolve(result);
    }
    function onOk() { cleanup(true); }
    function onCancel() { cleanup(false); }
    function onOverlay(e) { if (e.target === overlay) cleanup(false); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    overlay.addEventListener('click', onOverlay);
    overlay.classList.add('show');
  });
}

// ══════════════════════════════════════════
// SAUVEGARDE LOCALE (localStorage)
// ══════════════════════════════════════════
const SAVE_KEY = 'simulateur-immo-v1';

async function saveLocal() {
  const data = { loans, nextId, duree, loanGroups, nextGroupId, calcMode, apport, SECTIONS, remb, nextRembId, dureeConstructionMois, projetStartDate, savedAt: Date.now() };
  // Copie locale de secours (permet de retomber sur ses pattes hors-ligne)
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch(e) { /* tant pis, la sync en ligne prime */ }

  const btn = document.getElementById('btn-save-local');
  btn.classList.add('flash');
  setTimeout(() => btn.classList.remove('flash'), 500);

  const ok = await saveToSupabase();
  const d = new Date();
  const hhmm = d.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
  showSaveStatus(ok ? '☁️ Synchronisé à ' + hhmm : '⚠️ Sauvegardé sur cet appareil seulement (pas de connexion ?)', false);
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (Array.isArray(data.loans))   loans    = data.loans;
    if (typeof data.nextId === 'number') nextId = data.nextId;
    if (typeof data.duree  === 'number') duree  = data.duree;
    applyLoanGroups(data);
    if (typeof data.apport === 'number') apport = data.apport;
    if (Array.isArray(data.SECTIONS))    SECTIONS = data.SECTIONS;
    if (Array.isArray(data.remb))    remb    = data.remb;
    if (typeof data.nextRembId === 'number') nextRembId = data.nextRembId;
    if (typeof data.dureeConstructionMois === 'number') dureeConstructionMois = data.dureeConstructionMois;
    else if (typeof data.dureeConstructionAns === 'number') dureeConstructionMois = data.dureeConstructionAns * 12; // migration ancien format (années)
    if (typeof data.projetStartDate === 'string') projetStartDate = data.projetStartDate;
    // Sécurité nextId
    if (loans.length && loans.some(l=>l.id>=nextId)) nextId = Math.max(...loans.map(l=>l.id))+1;
    if (remb.length && remb.some(l=>l.id>=nextRembId)) nextRembId = Math.max(...remb.map(l=>l.id))+1;
    if (data.savedAt) {
      const d = new Date(data.savedAt);
      const date = d.toLocaleDateString('fr-FR', {day:'2-digit', month:'2-digit'});
      const hhmm = d.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
      showSaveStatus('↩️ Restauré — sauvegarde du ' + date + ' à ' + hhmm, true);
    }
    return true;
  } catch(e) {
    console.warn('Erreur chargement sauvegarde locale :', e);
    return false;
  }
}

// ══════════════════════════════════════════
// PARTAGE (fichier .json ou lien)
// ══════════════════════════════════════════
function getShareData() {
  return { loans, nextId, duree, loanGroups, nextGroupId, calcMode, apport, SECTIONS, remb, nextRembId, dureeConstructionMois, projetStartDate, savedAt: Date.now() };
}

function applyImportedData(data) {
  if (Array.isArray(data.loans))   loans    = data.loans;
  if (typeof data.nextId === 'number') nextId = data.nextId;
  if (typeof data.duree  === 'number') duree  = data.duree;
  applyLoanGroups(data);
  if (typeof data.apport === 'number') apport = data.apport;
  if (Array.isArray(data.SECTIONS))    SECTIONS = data.SECTIONS;
  if (Array.isArray(data.remb))    remb    = data.remb;
  if (typeof data.nextRembId === 'number') nextRembId = data.nextRembId;
  if (typeof data.dureeConstructionMois === 'number') dureeConstructionMois = data.dureeConstructionMois;
  else if (typeof data.dureeConstructionAns === 'number') dureeConstructionMois = data.dureeConstructionAns * 12; // migration ancien format (années)
  if (typeof data.projetStartDate === 'string') projetStartDate = data.projetStartDate;
  if (loans.length && loans.some(l=>l.id>=nextId)) nextId = Math.max(...loans.map(l=>l.id))+1;
  if (remb.length && remb.some(l=>l.id>=nextRembId)) nextRembId = Math.max(...remb.map(l=>l.id))+1;
}

function openShareModal() {
  document.getElementById('share-link-box').style.display = 'none';
  document.getElementById('share-modal').classList.add('show');
}
function closeShareModal() {
  document.getElementById('share-modal').classList.remove('show');
}
function openImportModal() {
  document.getElementById('import-modal').classList.add('show');
}
function closeImportModal() {
  document.getElementById('import-modal').classList.remove('show');
}
function importFromLocalStorage() {
  const ok = loadLocal(); // met déjà à jour les variables + affiche un statut si trouvée
  if (!ok) {
    alert('Aucune sauvegarde locale trouvée sur cet appareil.');
    return;
  }
  refreshAfterImport();
  closeImportModal();
}

function exportToLink() {
  const data = getShareData();
  const encoded = btoa(encodeURIComponent(JSON.stringify(data)));
  const url = location.origin + location.pathname + '#data=' + encoded;
  const box = document.getElementById('share-link-box');
  const output = document.getElementById('share-link-output');
  output.value = url;
  box.style.display = 'flex';
}

function copyShareLink() {
  const output = document.getElementById('share-link-output');
  output.select();
  navigator.clipboard.writeText(output.value).then(() => {
    showSaveStatus('🔗 Lien copié !', false);
  }).catch(() => {
    document.execCommand('copy');
  });
}

function importFromFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    let data;
    try {
      const raw = JSON.parse(e.target.result);
      if (raw && raw.enc === true) {
        const pw = await customPasswordPrompt('🔒 Sauvegarde chiffrée', 'Entre le mot de passe utilisé pour créer ce fichier.');
        if (!pw) { event.target.value = ''; return; }
        try {
          const plain = await decryptData(raw, pw);
          data = JSON.parse(plain);
        } catch (err) {
          alert('Mot de passe incorrect (ou fichier corrompu).');
          event.target.value = '';
          return;
        }
      } else {
        data = raw;
      }
    } catch(err) {
      alert('Fichier invalide : ' + err.message);
      event.target.value = '';
      return;
    }
    applyImportedData(data);
    refreshAfterImport();
    showSaveStatus('📥 Simulation importée (pense à sauvegarder 💾)', true);
    event.target.value = '';
  };
  reader.readAsText(file);
}

// ══════════════════════════════════════════
// CHIFFREMENT (Web Crypto API — AES-256-GCM + PBKDF2)
// Le fichier exporté est illisible sans le mot de passe.
// Rien n'est envoyé nulle part : tout se passe dans le navigateur.
// ══════════════════════════════════════════
function buf2b64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function b642buf(b64) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr.buffer;
}

async function deriveKey(password, saltBuf) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBuf, iterations: 150000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptData(plainText, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const enc = new TextEncoder();
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plainText));
  return { v: 1, enc: true, salt: buf2b64(salt), iv: buf2b64(iv), data: buf2b64(cipherBuf) };
}

async function decryptData(payload, password) {
  const salt = b642buf(payload.salt);
  const iv = new Uint8Array(b642buf(payload.iv));
  const key = await deriveKey(password, salt);
  const cipherBuf = b642buf(payload.data);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBuf);
  return new TextDecoder().decode(plainBuf);
}

async function exportToFileEncrypted() {
  const pw = await customPasswordPrompt('🔒 Chiffrer la sauvegarde', 'Choisis un mot de passe (à retenir — il sera nécessaire pour ré-importer ce fichier).');
  if (!pw) return;
  const data = getShareData();
  const payload = await encryptData(JSON.stringify(data), pw);
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0,10);
  a.href = url;
  a.download = 'simulation-immo-chiffree_' + stamp + '.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  closeShareModal();
  showSaveStatus('🔒 Sauvegarde chiffrée téléchargée — dépose-la dans ton Drive', true);
}

// ── Modale mot de passe (Promise-based, façon customConfirm) ──
let _pwResolve = null;
function customPasswordPrompt(title, message) {
  return new Promise(resolve => {
    _pwResolve = resolve;
    document.getElementById('password-modal-title').textContent = title || '🔒 Mot de passe';
    document.getElementById('password-modal-msg').textContent = message || '';
    const input = document.getElementById('password-modal-input');
    input.value = '';
    input.onkeydown = (e) => { if (e.key === 'Enter') confirmPasswordPrompt(); };
    document.getElementById('password-modal').classList.add('show');
    setTimeout(() => input.focus(), 50);
  });
}
function confirmPasswordPrompt() {
  const val = document.getElementById('password-modal-input').value;
  document.getElementById('password-modal').classList.remove('show');
  if (_pwResolve) { _pwResolve(val || null); _pwResolve = null; }
}
function cancelPasswordPrompt() {
  document.getElementById('password-modal').classList.remove('show');
  if (_pwResolve) { _pwResolve(null); _pwResolve = null; }
}

function refreshAfterImport() {
  const dcInput = document.getElementById('duree-construction-input');
  if (dcInput) dcInput.value = dureeConstructionMois || '';
  const psInput = document.getElementById('projet-start-date');
  if (psInput) psInput.value = projetStartDate || '';
  renderLoans();
  renderBudget();
  renderRemb();
  if (apport > 0) {
    const apportInput = document.getElementById('apport-input');
    if (apportInput) { apportInput.value = apport; refreshProjet(); }
  }
}

function loadFromLinkIfPresent() {
  const hash = location.hash;
  if (!hash.startsWith('#data=')) return false;
  try {
    const encoded = hash.slice(6);
    const data = JSON.parse(decodeURIComponent(atob(encoded)));
    applyImportedData(data);
    showSaveStatus('🔗 Simulation chargée depuis le lien', true);
    // Nettoie l'URL pour ne pas la recharger en boucle et éviter de l'écraser
    history.replaceState(null, '', location.pathname);
    return true;
  } catch(err) {
    console.warn('Lien de partage invalide :', err);
    return false;
  }
}

function showSaveStatus(msg, isRestored) {
  const el = document.getElementById('save-status');
  if (!el) return;
  el.textContent = msg;
  el.className = 'save-status show' + (isRestored ? ' restored' : '');
}

// ══════════════════════════════════════════
// EXPORT VERS GOOGLE SHEET (via Apps Script Web App)
// ══════════════════════════════════════════
// Clés localStorage scopées par foyer : chaque foyer a sa propre config
// Google Sheet, pour qu'un nouveau foyer démarre avec des champs vierges.
function gsheetStorageKey(base) {
  return base + '_' + (currentHouseholdId || 'default');
}

function saveGsheetConfig() {
  const url = document.getElementById('gsheet-url')?.value.trim() || '';
  const key = document.getElementById('gsheet-key')?.value.trim() || '';
  const folderId = document.getElementById('gsheet-folder-id')?.value.trim() || '';
  try {
    localStorage.setItem(gsheetStorageKey('simu_gsheet_url'), url);
    localStorage.setItem(gsheetStorageKey('simu_gsheet_key'), key);
    localStorage.setItem(gsheetStorageKey('simu_gsheet_folder_id'), folderId);
  } catch (e) { /* stockage indisponible, tant pis */ }
}

function loadGsheetConfig() {
  try {
    const url = localStorage.getItem(gsheetStorageKey('simu_gsheet_url')) || '';
    const key = localStorage.getItem(gsheetStorageKey('simu_gsheet_key')) || '';
    const folderId = localStorage.getItem(gsheetStorageKey('simu_gsheet_folder_id')) || '';
    const urlEl = document.getElementById('gsheet-url');
    const keyEl = document.getElementById('gsheet-key');
    const folderEl = document.getElementById('gsheet-folder-id');
    if (urlEl) urlEl.value = url;
    if (keyEl) keyEl.value = key;
    if (folderEl) folderEl.value = folderId;
  } catch (e) { /* rien à charger */ }
}

function setGsheetStatus(msg, cls) {
  const el = document.getElementById('gsheet-status');
  if (!el) return;
  el.textContent = msg;
  el.className = 'gsheet-status ' + (cls || '');
}

// Libellé court d'un avenant, utilisé dans la colonne "Notes" de l'export Sheet
function avenantShortLabel(av) {
  if (av.type === 'remb_anticipe') return '💰 Remb. anticipé ' + eurP(av.montant);
  if (av.type === 'deblocage')     return '🏗️ Déblocage ' + eurP(av.montant);
  if (av.type === 'debut_capital') return '🔑 Fin de différé';
  if (av.type === 'assurance')     return '🛡️ Assurance ' + av.nouvelleAssuranceTaux + '%/an';
  if (av.type === 'taux')          return '📉 Taux ' + av.nouveauTaux + '%';
  return 'Avenant';
}

// Construit un tableau de notes (une entrée par mois, chaîne vide si rien à
// signaler) rassemblant les avenants d'un prêt à leur mois d'effet réel —
// aligné sur le même index que "values"/"phases" pour l'export Sheet.
function buildAvenantNotesByMonth(loan, numMonths) {
  const notes = new Array(numMonths).fill('');
  (loan.avenants || []).forEach(av => {
    const atMonth = avenantMonthIndex(loan, av);
    if (atMonth < 0 || atMonth >= numMonths) return;
    const label = avenantShortLabel(av);
    notes[atMonth] = notes[atMonth] ? notes[atMonth] + ' + ' + label : label;
  });
  return notes;
}

// Construit le payload d'export : un instantané daté par prêt
function buildGsheetPayload() {
  const key = document.getElementById('gsheet-key')?.value.trim() || '';
  const folderId = document.getElementById('gsheet-folder-id')?.value.trim() || '';
  let totalPaye = 0, totalRestant = 0, totalInteretRestant = 0, totalInteret = 0, totalCapital = 0, totalCredit = 0, doneCount = 0, mensualiteTotale = 0, totalFrais = 0;
  let totAssPayee = 0, totAssRest = 0, totIntPur = 0, totIntRestPur = 0, totFraisPur = 0;
  const loansData = remb.map(loan => {
    const st = getLoanStats(loan);
    // valeur par mois : montant remboursé si payé (banque + assurance, pour
    // que la somme de la colonne "Total mensuel" dans Historique corresponde
    // exactement à "Déjà payé" dans le bilan — même base partout), sinon vide (null)
    const values = st.rows.map(r => r.state === 1 ? Math.round((r.mens + (r.assurance || 0)) * 100) / 100 : null);
    // phase par mois : 'interet_seul' (construction) vs 'annuite'/'fixe' (remboursement du capital)
    const phases = st.rows.map(r => r.phase);
    // note par mois : description des avenants prenant effet ce mois-là
    // (déblocage, fin de différé, changement de taux/assurance, remb. anticipé…)
    const notes = buildAvenantNotesByMonth(loan, st.rows.length);
    totalPaye += st.paye + st.assurancePayee;
    // "Intérêts" = intérêts + assurance partout, y compris dans l'export Sheet
    // (choix assumé : l'assurance est comptée comme faisant partie du coût des
    // intérêts, pas affichée à part).
    totalInteret += st.interetPaye + st.assurancePayee;
    totalCapital += st.capitalPaye;
    totalRestant += st.capitalRestantDu;
    totalInteretRestant += st.interetRestant + st.assuranceRestante;
    totalFrais += st.fraisIntercalairesPayes + st.assuranceDiffPayee;
    totAssPayee += st.assurancePayee; totAssRest += st.assuranceRestante; totIntPur += st.interetPaye; totIntRestPur += st.interetRestant; totFraisPur += st.fraisIntercalairesPayes;
    doneCount += st.traitees;
    totalCredit += st.totalCredit;
    if (st.isOngoing) mensualiteTotale += st.mensActuelleTotale;
    // Capital réellement débloqué à ce jour : pour un prêt classique (pas de
    // différé), c'est le montant total dès le départ. Pour un prêt à différé,
    // c'est la somme des avenants "déblocage" déjà ajoutés (peut être < montant).
    const montantTotal = Math.round((parseFloat(loan.montant) || 0) * 100) / 100;
    const montantDebloque = loan.differe ? Math.round(st.dejaDebloque * 100) / 100 : montantTotal;
    return {
      label: loan.label || 'Prêt',
      values,
      phases,
      notes,
      montantDebloque,
      montantTotal,
      mensActuelle: Math.round(st.mensActuelle * 100) / 100,
      mensActuelleTotale: Math.round(st.mensActuelleTotale * 100) / 100,
      paye: Math.round((st.paye + st.assurancePayee) * 100) / 100,
      capitalPaye: Math.round(st.capitalPaye * 100) / 100,
      interetPaye: Math.round((st.interetPaye + st.assurancePayee) * 100) / 100,
      restant: Math.round(st.capitalRestantDu * 100) / 100,
      interetRestant: Math.round((st.interetRestant + st.assuranceRestante) * 100) / 100,
      // Champs « purs » (assurance séparée) — ajoutés sans modifier les anciens pour rester compatible avec Code.gs
      assurancePayee: Math.round(st.assurancePayee * 100) / 100,
      assuranceRestante: Math.round(st.assuranceRestante * 100) / 100,
      interetPayePur: Math.round(st.interetPaye * 100) / 100,
      interetRestantPur: Math.round(st.interetRestant * 100) / 100,
      fraisIntercalairesPur: Math.round(st.fraisIntercalairesPayes * 100) / 100,
      fraisIntercalairesRestants: Math.round(st.fraisIntercalairesRestants * 100) / 100,
      fraisIntercalaires: Math.round((st.fraisIntercalairesPayes + st.assuranceDiffPayee) * 100) / 100,
      traitees: st.traitees,
      totalMensualites: st.totalCredit
    };
  });
  const maxMonths = loansData.reduce((m, l) => Math.max(m, l.values.length), 0);
  const bilanGlobal = {
    traitees: doneCount,
    totalMensualites: totalCredit,
    totalPaye: Math.round(totalPaye * 100) / 100,
    totalFraisIntercalaires: Math.round(totalFrais * 100) / 100,
    totalAssurancePayee: Math.round(totAssPayee * 100) / 100,
    totalAssuranceRestante: Math.round(totAssRest * 100) / 100,
    totalInteretPayePur: Math.round(totIntPur * 100) / 100,
    totalInteretRestantPur: Math.round(totIntRestPur * 100) / 100,
    totalFraisIntercalairesPur: Math.round(totFraisPur * 100) / 100,
    totalRestant: Math.round(totalRestant * 100) / 100,
    totalInteretRestant: Math.round(totalInteretRestant * 100) / 100,
    totalInteret: Math.round(totalInteret * 100) / 100,
    totalCapital: Math.round(totalCapital * 100) / 100,
    mensualiteTotale: Math.round(mensualiteTotale * 100) / 100
  };
  return { secret: key, folderId, maxMonths, loans: loansData, bilanGlobal };
}

async function exportToGoogleSheet() {
  const url = document.getElementById('gsheet-url')?.value.trim();
  if (!url) { setGsheetStatus('⚠️ Colle d\'abord l\'URL de ton Web App Apps Script.', 'err'); return; }
  if (!remb.length) { setGsheetStatus('⚠️ Aucun prêt à exporter.', 'err'); return; }
  const payload = buildGsheetPayload();
  setGsheetStatus('⏳ Envoi en cours...', 'pending');

  const fetchOpts = {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // évite le préflight CORS
    body: JSON.stringify(payload)
  };

  // 1ère tentative : requête normale, pour pouvoir lire la réponse du script (succès/erreur détaillée)
  try {
    const res = await fetch(url, fetchOpts);
    try {
      const json = await res.json();
      if (json.ok === false) { setGsheetStatus('❌ Erreur côté script : ' + (json.error || 'inconnue'), 'err'); return; }
      setGsheetStatus('✅ Échéancier mis à jour (' + payload.loans.length + ' prêt(s), ' + payload.maxMonths + ' mois)', 'ok');
      return;
    } catch (e) {
      // Réponse reçue mais pas lisible en JSON : on considère que si res.ok, c'est bon
      if (res.ok) { setGsheetStatus('✅ Échéancier mis à jour (' + payload.loans.length + ' prêt(s), ' + payload.maxMonths + ' mois)', 'ok'); return; }
    }
  } catch (e) {
    // "Failed to fetch" : très souvent un blocage CORS côté navigateur sur la réponse d'Apps Script,
    // alors que l'écriture côté Sheet a pu réussir quand même. On retente en no-cors ci-dessous.
  }

  // 2e tentative : mode no-cors — on ne peut plus lire la réponse (opaque), mais la requête part bien
  // et le script s'exécute côté serveur (l'écriture dans le Sheet a lieu même sans confirmation lisible).
  try {
    await fetch(url, { ...fetchOpts, mode: 'no-cors' });
    setGsheetStatus('📤 Envoyé (réponse non vérifiable à cause des CORS) — va vérifier ton Sheet.', 'pending');
  } catch (e) {
    setGsheetStatus('❌ Échec de l\'envoi : ' + e.message + ' (vérifie l\'URL, et que le déploiement est bien accessible à "Tout le monde")', 'err');
  }
}

// ══════════════════════════════════════════
// SAUVEGARDE CHIFFRÉE SUR DRIVE (même fichier, toujours écrasé)
// Réutilise l'URL + clé déjà configurées pour l'export Échéancier.
// ══════════════════════════════════════════
async function pushBackupToDrive() {
  const url = document.getElementById('gsheet-url')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_url')) || '';
  const key = document.getElementById('gsheet-key')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_key')) || '';
  const folderId = document.getElementById('gsheet-folder-id')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_folder_id')) || '';
  if (!url) { alert('Configure d\'abord l\'URL de ton Web App Apps Script (onglet Échéancier).'); return; }
  const pw = await customPasswordPrompt('🔒 Envoyer vers Drive', 'Mot de passe pour chiffrer avant l\'envoi (ta compagne devra le connaître pour récupérer).');
  if (!pw) return;
  const data = getShareData();
  const payload = await encryptData(JSON.stringify(data), pw);
  const fetchOpts = {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // évite le préflight CORS
    body: JSON.stringify({ secret: key, type: 'backup', payload, folderId })
  };
  try {
    const res = await fetch(url, fetchOpts);
    try {
      const json = await res.json();
      if (json.ok === false) { alert('Erreur côté script : ' + (json.error || 'inconnue')); return; }
      closeShareModal();
      showSaveStatus('🔒📤 Sauvegarde envoyée vers Drive', false);
      return;
    } catch (e) {
      if (res.ok) { closeShareModal(); showSaveStatus('🔒📤 Sauvegarde envoyée vers Drive', false); return; }
    }
  } catch (e) { /* on retente en no-cors ci-dessous */ }
  try {
    await fetch(url, { ...fetchOpts, mode: 'no-cors' });
    closeShareModal();
    showSaveStatus('📤 Envoyé (réponse non vérifiable à cause des CORS) — va vérifier depuis l\'autre appareil', false);
  } catch (e) {
    alert('Échec de l\'envoi : ' + e.message);
  }
}

async function pullBackupFromDrive() {
  const url = document.getElementById('gsheet-url')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_url')) || '';
  const key = document.getElementById('gsheet-key')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_key')) || '';
  const folderId = document.getElementById('gsheet-folder-id')?.value.trim() || localStorage.getItem(gsheetStorageKey('simu_gsheet_folder_id')) || '';
  if (!url) { alert('Configure d\'abord l\'URL de ton Web App Apps Script (onglet Échéancier).'); return; }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // évite le préflight CORS
      body: JSON.stringify({ secret: key, type: 'pull', folderId })
    });
    const json = await res.json();
    if (!json.ok) { alert(json.error || 'Aucune sauvegarde trouvée sur le Drive.'); return; }
    const pw = await customPasswordPrompt('🔒 Récupérer depuis Drive', 'Mot de passe utilisé pour chiffrer cette sauvegarde.');
    if (!pw) return;
    let plain;
    try {
      plain = await decryptData(json.payload, pw);
    } catch (err) {
      alert('Mot de passe incorrect.');
      return;
    }
    const data = JSON.parse(plain);
    applyImportedData(data);
    refreshAfterImport();
    closeImportModal();
    showSaveStatus('🔒📥 Sauvegarde récupérée depuis Drive (' + new Date(json.savedAt).toLocaleString('fr-FR') + ')', true);
  } catch (err) {
    alert('Échec de la récupération : ' + err.message + ' (vérifie l\'URL et que le déploiement Apps Script est à jour)');
  }
}

// ══════════════════════════════════════════
// INIT
// ══════════════════════════════════════════
// ══════════════════════════════════════════
// PRÊTS « ÉCHÉANCIER BANQUE » : le tableau LCL est la source de vérité (aucun calcul d'annuité).
//  - amortissement : capital + intérêts lus tels quels dans le tableau ;
//  - phase de différé (avant le 1er capital) : intérêts intercalaires = UNIQUEMENT sur le capital déjà débloqué
//    (déblocages saisis), au prorata des jours — 0 € tant que rien n'est débloqué ;
//  - assurance : échéancier unique de l'assureur (par personne, par année) réparti entre les prêts encore actifs.
// ══════════════════════════════════════════
// LCL_DATA : voir lcl-data.js (chargé avant ce fichier)


function tableAssurance(loan, i) {
  const per = loan.assurancePeriodes, w = parseFloat(loan.assuranceW) || 0;
  if (!per || !per.length || !w) return 0;
  const total = (per[Math.floor(i / 12)] || 0) * (parseFloat(loan.assurancePers) || 2);
  let sum = 0;
  remb.forEach(l => { if (l.table && (parseFloat(l.assuranceW) || 0) > 0 && i < tableShape(l).N) sum += parseFloat(l.assuranceW); });
  return sum ? r2(total * w / sum) : 0;
}
const _faCache = new WeakMap();
const PTZ_MISE_A_DISPO_MAX = 36; // mois max de mise à disposition des fonds (le reste du différé du tableau = différé réglementaire)
function isDiffereFixe(loan) { return !!loan.table && (loan.differeFixe === true || /ptz/i.test(loan.label || '')); }
// Forme d'un prêt « tableau banque » : n mois au tableau, fa = 1er mois avec capital,
// D = longueur effective du différé (raccourcie par une « fin de différé » déclarée, sauf différé réglementaire PTZ), N = durée effective.
function tableShape(loan) {
  const cap = loan.table.cap, n = cap.length;
  let fa = _faCache.get(cap);
  if (fa === undefined) { fa = cap.findIndex(x => x > 0.005); if (fa < 0) fa = n; _faCache.set(cap, fa); }
  let D = fa;
  const debut = (loan.avenants || []).find(a => a.type === 'debut_capital');
  if (debut && projetStartDate) {
    const m = avenantMonthIndex(loan, debut);
    // PTZ : le différé réglementaire (ex. 60 − 36 = 24 mois) s'ajoute APRÈS la fin de la mise à disposition des fonds ;
    // raccourcir la mise à disposition avance donc aussi le début du remboursement du PTZ.
    const reg = isDiffereFixe(loan) ? Math.max(0, fa - PTZ_MISE_A_DISPO_MAX) : 0;
    D = Math.max(0, Math.min(fa, m + reg));
  }
  return { n, fa, D, N: D + (n - fa), debut };
}
function computeTableSchedule(loan) {
  const cap = loan.table.cap, int = loan.table.int, n = cap.length;
  const t = (parseFloat(loan.taux) || 0) / 1200;
  const montant = parseFloat(loan.montant) || cap.reduce((a, b) => a + b, 0);
  const debl = (loan.avenants || []).filter(a => a.type === 'deblocage').map(a => ({
    m: avenantMonthIndex(loan, a), montant: parseFloat(a.montant) || 0,
    date: (a.dateISO && projetStartDate) ? new Date(a.dateISO + 'T00:00:00') : null }));
  const sh = tableShape(loan), firstAmort = sh.fa, D = sh.D, N = sh.N;
  const rows = []; let rembourse = 0;
  for (let i = 0; i < N; i++) {
    const phase = i < D ? 'interet_seul' : 'annuite';
    let interet = 0, principal = 0;
    if (phase === 'interet_seul') {
      if (t > 0) debl.forEach(d => {
        if (projetStartDate && d.date) {
          const ms = addMonthsDate(projetStartDate, i), me = addMonthsDate(projetStartDate, i + 1);
          const tot = Math.max(1, daysBetweenDates(ms, me));
          if (d.date <= ms) interet += d.montant * t;
          else if (d.date < me) interet += d.montant * t * daysBetweenDates(d.date, me) / tot;
        } else if (d.m <= i) interet += d.montant * t;
      });
      interet = r2(interet);
    } else { const k = firstAmort + (i - D); interet = int[k]; principal = cap[k]; }
    rows.push({ i, state: loan.checked[i] || 0, mens: r2(principal + interet), interet, principal,
      capitalAvant: r2(montant - rembourse), assurance: tableAssurance(loan, i), phase,
      capitalRestantTotal: r2(Math.max(0, montant - rembourse - principal)) });
    rembourse += principal;
  }
  rows.capitalFinal = 0;
  rows.capitalFinalTotal = r2(Math.max(0, montant - rembourse));
  return rows;
}
function lclTableLoans() {
  return LCL_DATA.loans.map(l => ({
    id: nextRembId++, label: l.label, montant: r2(l.cap.reduce((a, b) => a + b, 0)), duree: l.cap.length / 12, taux: l.taux,
    checked: [], avenants: [], differe: true, differeFixe: /ptz/i.test(l.label), mode: 'lineaire', assuranceTaux: '', echeancierRanges: [], assuranceRanges: [], differeRegMois: 0,
    table: { cap: l.cap, int: l.int }, assuranceW: l.w, assurancePeriodes: LCL_DATA.periods.slice(), assurancePers: 2 }));
}
async function chargerPretsLCL() {
  const ok = await customConfirm(
    'Remplacer les prêts de cet onglet par les 4 prêts LCL (tableaux de la banque + assurance CACI) ?\n\n' +
    '• Les prêts dont le nom contient « famil » sont conservés.\n' +
    '• Aucun déblocage n\'est créé : saisis-les au fil de l\'eau (➕ Déblocage), les intérêts intercalaires n\'apparaissent qu\'à ce moment.\n' +
    '• Date de départ = 27/10/2026 si elle est vide.', '🏦 Prêts LCL');
  if (!ok) return;
  if (!projetStartDate) projetStartDate = '2026-10-27';
  const keep = remb.filter(l => /famil/i.test(l.label || ''));
  remb = lclTableLoans().concat(keep);
  expandedLoans.clear();
  refreshAfterImport();
  showSaveStatus('🏦 4 prêts LCL chargés (pense à sauvegarder 💾)', false);
}
// ── Collage d'un tableau (PDF LCL) ou de l'échéancier d'assurance ──
let pasteState = null;
function openPasteModal(kind, loanId) {
  pasteState = { kind, loanId };
  const isA = kind === 'assurance';
  document.getElementById('paste-title').textContent = isA ? '🛡️ Échéancier d\'assurance' : '📋 Tableau d\'amortissement LCL';
  document.getElementById('paste-desc').textContent = isA
    ? 'Colle l\'échéancier des cotisations (lignes « 07/10/2026 à 06/10/2027  25,94 € »). Montants par personne, pour l\'ensemble des prêts.'
    : 'Colle le texte du tableau d\'amortissement (lignes « 037 51,50 33,17 0,00 84,67 19 948,50 … »). Il remplace l\'échéancier de ce prêt.';
  document.getElementById('paste-persons-wrap').style.display = isA ? '' : 'none';
  document.getElementById('paste-text').value = '';
  document.getElementById('paste-error').textContent = '';
  document.getElementById('paste-modal').classList.add('show');
}
function closePasteModal() { document.getElementById('paste-modal').classList.remove('show'); pasteState = null; }
function pNum(t) { return parseFloat(String(t).replace(/\s/g, '').replace(',', '.')); }
function parseAssurancePeriodes(text) {
  const out = []; const re = /\d{2}\/\d{2}\/\d{4}\s*[àa-]\s*\d{2}\/\d{2}\/\d{4}\s+(\d+(?:[.,]\d+)?)/g; let m;
  while ((m = re.exec(text.replace(/[  ]/g, ' '))) !== null) out.push(pNum(m[1]));
  return out;
}
function savePasteModal() {
  if (!pasteState) return;
  const txt = document.getElementById('paste-text').value, err = document.getElementById('paste-error');
  const per = parseAssurancePeriodes(txt);
  if (!per.length) { err.textContent = '⚠️ Aucune ligne « jj/mm/aaaa à jj/mm/aaaa montant » reconnue.'; return; }
  const pers = parseInt(document.getElementById('paste-persons').value) || 2;
  remb.filter(l => l.table).forEach(l => { l.assurancePeriodes = per.slice(); l.assurancePers = pers; });
  closePasteModal(); renderRemb(); showSaveStatus('🛡️ Échéancier d\'assurance enregistré : ' + per.length + ' périodes (pense à sauvegarder 💾)', false);
}
function validateTableLoan(id) {
  const loan = remb.find(l => l.id === id); if (!loan) return;
  loan.montant = document.getElementById('remb-montant-' + id).value.replace(',', '.');
  loan.taux = document.getElementById('remb-taux-' + id).value.replace(',', '.');
  renderRemb(); showSaveStatus('✓ Prêt mis à jour (pense à sauvegarder 💾)', false);
}
function tableLoanCardHtml(loan, i, actionsHtml) {
  const sh = tableShape(loan);
  const dl = (loan.avenants || []).filter(a => a.type === 'deblocage' || a.type === 'debut_capital')
    .sort((a, b) => (a.dateISO || '') < (b.dateISO || '') ? -1 : 1);
  const dlHtml = dl.length ? dl.map(a => '<div class="avenant-item"' + (a.type === 'deblocage' ? ' onclick="openAvenantModal(' + loan.id + ',' + a.id + ')" title="Cliquer pour modifier"' : '') + '><span>' + esc(describeAvenant(a)) +
      '</span><button class="avenant-del" onclick="event.stopPropagation();deleteAvenant(' + loan.id + ',' + a.id + ')">×</button></div>').join('')
    : '<div class="avenant-empty">Aucun déblocage — pas d\'intérêts intercalaires tant que rien n\'est débloqué</div>';
  const shifted = sh.D < sh.fa ? ' · ⏩ fin de différé avancée de ' + (sh.fa - sh.D) + ' mois' : '';
  const fixe = isDiffereFixe(loan) ? ' · dont ' + Math.max(0, sh.fa - PTZ_MISE_A_DISPO_MAX) + ' mois de différé réglementaire après la fin de mise à disposition' : '';
  return '<div class="loan-header"><input class="loan-label" type="text" placeholder="Prêt ' + (i + 1) + '" value="' + esc(loan.label) + '" oninput="updateRemb(' + loan.id + ',\'label\',this.value)" />' + actionsHtml + '</div>' +
    '<div class="loan-inputs"><div class="input-wrap montant"><input type="text" inputmode="numeric" id="remb-montant-' + loan.id + '" placeholder="Montant" value="' + loan.montant + '" oninput="this.value=this.value.replace(/[^0-9.,]/g,\'\')" /><span class="input-unit">€</span></div>' +
    '<div class="input-wrap taux"><input type="text" inputmode="decimal" id="remb-taux-' + loan.id + '" placeholder="Taux" value="' + loan.taux + '" oninput="this.value=this.value.replace(/[^0-9.,]/g,\'\')" /><span class="input-unit">%</span></div></div>' +
    '<div class="differe-card-note" style="border:none;margin:6px 0 0;padding:0">🏦 Échéancier LCL : ' + sh.N + ' mois · différé jusqu\'au mois ' + sh.D + ' · amortissement du mois ' + (sh.D + 1) + ' au mois ' + sh.N + shifted + fixe + '. Le taux ne sert qu\'aux intérêts intercalaires.</div>' +
    '<button class="btn-validate-remb" onclick="validateTableLoan(' + loan.id + ')">✓ Valider</button>' +
    '<div class="remb-summary-grid" id="remb-summary-' + loan.id + '"></div>' +
    '<div class="avenant-actions"><button class="btn-avenant" onclick="openAvenantModal(' + loan.id + ')">➕ Déblocage</button>' +
    '<button class="avenant-toggle" onclick="openEcheancierLoanModal(' + loan.id + ')">📊 Échéancier du prêt</button></div>' +
    '<div class="avenant-history open" style="margin-top:6px">' + dlHtml + '</div>';
}
// Échéancier d'un prêt, même présentation que l'échéancier global (paliers stables)
function openEcheancierLoanModal(id) {
  const loan = remb.find(l => l.id === id); if (!loan) return;
  const rows = computeAmortSchedule(loan), groups = [];
  rows.forEach((r, i) => {
    const vec = [r.principal, r.interet, r.assurance || 0].map(v => Math.round(v * 100) / 100);
    const last = groups[groups.length - 1];
    if (last && vecEquals(last.vec, vec)) last.fin = i + 1; else groups.push({ debut: i + 1, fin: i + 1, vec });
  });
  document.getElementById('eg-title').textContent = '📊 ' + (loan.label || 'Prêt');
  document.getElementById('eg-desc').textContent = 'Échéancier de ce prêt, regroupé par palier de mensualité stable : capital, intérêts (intercalaires pendant le différé) et assurance.';
  let html = '<div class="eg-table-wrap"><table class="eg-table"><thead><tr><th>Période</th><th>Capital</th><th>Intérêts</th><th>Assurance</th><th>Échéance totale</th></tr></thead><tbody>';
  groups.forEach(g => {
    const periode = g.debut === g.fin ? (g.debut + ' mois') : (g.debut + ' à ' + g.fin + ' mois');
    html += '<tr><td>' + periode + '</td><td>' + eurP(g.vec[0]) + '</td><td>' + eurP(g.vec[1]) + '</td><td>' + eurP(g.vec[2]) + '</td><td class="eg-total">' + eurP(g.vec[0] + g.vec[1] + g.vec[2]) + '</td></tr>';
  });
  document.getElementById('echeancier-global-body').innerHTML = html + '</tbody></table></div>';
  document.getElementById('echeancier-global-modal').classList.add('show');
}

(async function boot() {
  const ready = await initAuth();
  if (!ready) return; // écran de login ou de foyer affiché, on s'arrête là

  const loadedFromLink = loadFromLinkIfPresent();
  if (!loadedFromLink) {
    const loadedOnline = await loadFromSupabase();
    if (!loadedOnline) loadLocal(); // filet de sécurité (hors-ligne, ou tout premier chargement)
  }
  loadGsheetConfig();
  (function() {
    const dcInput = document.getElementById('duree-construction-input');
    if (dcInput) dcInput.value = dureeConstructionMois || '';
    const psInput = document.getElementById('projet-start-date');
    if (psInput) psInput.value = projetStartDate || '';
  })();
  renderLoans();
  renderBudget();
  renderRemb();
  if (apport > 0) { document.getElementById("apport-input").value = apport; refreshProjet(); }
  applyHouseholdNameToHeaders();
  subscribeToSupabaseChanges();
})();
