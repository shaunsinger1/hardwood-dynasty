// IndexedDB save manager + JSON roster/league import & export

const DB_NAME = 'hardwood_dynasty_db';
const DB_VERSION = 1;
const STORE = 'leagues';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLeague(league) {
  try {
    const db = await openDB();
    league.lastSaved = Date.now();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(league);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
    return false;
  }
}

export async function listLeagues() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).sort((a, b) => (b.lastSaved || 0) - (a.lastSaved || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function loadLeague(id) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteLeague(id) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export function exportLeagueJSON(league, filename = null) {
  const name = filename || `hardwood-dynasty-${league.userTeamId}-${league.seasonYear}.json`;
  const blob = new Blob([JSON.stringify(league, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRosterJSON(league) {
  const payload = {
    format: 'hardwood-dynasty-roster-v1',
    seasonYear: league.seasonYear,
    teams: league.teams.map(t => ({
      id: t.id, city: t.city, name: t.name, abbr: t.abbr,
      conf: t.conf, div: t.div, primary: t.primary, secondary: t.secondary, arena: t.arena,
    })),
    players: league.players.map(p => ({
      name: p.name, pos: p.pos, age: p.age, heightIn: p.heightIn, weight: p.weight,
      jersey: p.jersey, teamId: p.teamId, attrs: p.attrs, ovr: p.ovr, potential: p.potential,
      contract: p.contract, archetype: p.archetype, badges: p.badges,
    })),
  };
  exportLeagueJSON(payload, `hardwood-roster-${league.seasonYear}.json`);
}

export async function importJSONFile(file) {
  const text = await file.text();
  return JSON.parse(text);
}
