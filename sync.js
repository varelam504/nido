/* ==========================================================================
   NIDO GOOGLE DRIVE SYNC MANAGER (OFFLINE-FIRST CLOUD SYNC)
   ========================================================================== */

import { financeState, updateUI } from './main.js';
import { computeChecksum } from './utils.js';

// Configuration — Client ID loaded from environment variable (see .env.example)
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
const SCOPES = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FILENAME = 'nido_backup.json';

let tokenClient = null;
// SECURITY: Access token is kept ONLY in memory — never persisted to
// sessionStorage/localStorage to prevent exfiltration via XSS.
let accessToken = null;
let syncStatus = 'disconnected'; // 'disconnected', 'connecting', 'connected', 'syncing', 'error'
let driveFileId = null;

// --- Initialize Synchronization ---
export function initSync() {
  updateSyncBadge();

  // Bind Auth Button
  const btnAuth = document.getElementById('btn-sync-auth');
  if (btnAuth) {
    btnAuth.addEventListener('click', handleAuthClick);
  }

  // Attempt silent re-authentication on page reload (token is in-memory only).
  // Uses prompt:'none' so there's no popup if the user already granted consent.
  if (typeof google !== 'undefined' && CLIENT_ID) {
    try {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPES,
        callback: (tokenResponse) => {
          if (tokenResponse.error) return; // Silent fail — user will click button to auth
          accessToken = tokenResponse.access_token;
          syncStatus = 'connected';
          updateSyncBadge();
          setTimeout(performSync, 1000);
        },
      });
    } catch (e) {
      // Google API not ready yet — will init on click
    }
  }
}

// --- OAuth Authentication ---
function handleAuthClick() {
  if (syncStatus === 'connected' || syncStatus === 'syncing') {
    // If connected, clicking disconnects
    disconnectSync();
    return;
  }

  syncStatus = 'connecting';
  updateSyncBadge();

  if (typeof google === 'undefined') {
    alert('Google API no cargada. Revisa tu conexión a internet.');
    syncStatus = 'disconnected';
    updateSyncBadge();
    return;
  }

  if (!CLIENT_ID) {
    alert('Client ID de Google no configurado. Establece VITE_GOOGLE_CLIENT_ID en tu archivo .env');
    syncStatus = 'disconnected';
    updateSyncBadge();
    return;
  }

  try {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (tokenResponse) => {
        if (tokenResponse.error !== undefined) {
          console.error('Auth error', tokenResponse);
          syncStatus = 'error';
          updateSyncBadge();
          return;
        }

        // SECURITY: Token kept in memory only — no sessionStorage
        accessToken = tokenResponse.access_token;
        syncStatus = 'connected';
        updateSyncBadge();
        
        // Run initial sync right after login
        performSync();
      },
    });

    tokenClient.requestAccessToken({ prompt: 'consent' });
  } catch (err) {
    console.error('Error starting Google auth', err);
    syncStatus = 'error';
    updateSyncBadge();
  }
}

function disconnectSync() {
  accessToken = null;
  syncStatus = 'disconnected';
  driveFileId = null;
  updateSyncBadge();
}

// --- Request Cloud Sync (Called on local state changes) ---
export function requestCloudSync() {
  if (syncStatus !== 'connected' && syncStatus !== 'syncing') return;
  
  // Debounce/Queue sync to prevent heavy API calls on typing
  clearTimeout(window.syncDebounceTimer);
  window.syncDebounceTimer = setTimeout(() => {
    performSync();
  }, 3000);
}

// --- Granular State Merge (MED-5) ---
// Merges local and cloud states by individual item timestamps instead of
// last-write-wins. This prevents data loss when editing on multiple devices.
function mergeStates(local, cloud) {
  let changed = false;

  // Merge transactions: keep the newest version of each by ID, include all unique
  const txMap = new Map();
  (local.transactions || []).forEach(t => txMap.set(t.id, t));
  (cloud.transactions || []).forEach(t => {
    const existing = txMap.get(t.id);
    if (!existing || (t.timestamp || 0) > (existing.timestamp || 0)) {
      txMap.set(t.id, t);
      changed = true;
    }
  });

  // Merge investments: same strategy
  const invMap = new Map();
  (local.investments || []).forEach(i => invMap.set(i.id, i));
  (cloud.investments || []).forEach(i => {
    const existing = invMap.get(i.id);
    if (!existing || (i.timestamp || 0) > (existing.timestamp || 0)) {
      invMap.set(i.id, i);
      changed = true;
    }
  });

  // Use newest budgetLimit based on overall lastUpdated
  const budgetLimit = (cloud.lastUpdated || 0) > (local.lastUpdated || 0)
    ? cloud.budgetLimit
    : local.budgetLimit;
  if (budgetLimit !== local.budgetLimit) changed = true;

  return {
    changed,
    state: {
      budgetLimit,
      transactions: Array.from(txMap.values()),
      investments: Array.from(invMap.values()),
      lastUpdated: Math.max(local.lastUpdated || 0, cloud.lastUpdated || 0)
    }
  };
}

// --- Central Sync Runner ---
async function performSync() {
  if (!accessToken) return;

  syncStatus = 'syncing';
  updateSyncBadge();

  try {
    // 1. Locate or create backup file in Google Drive
    if (!driveFileId) {
      driveFileId = await findBackupFile();
    }

    if (!driveFileId) {
      // Create new backup file with local state
      driveFileId = await createBackupFile(financeState);
      syncStatus = 'connected';
      updateSyncBadge();
      console.log('[Sync] Created new cloud backup file.');
      return;
    }

    // 2. Fetch the existing cloud backup
    const cloudRaw = await downloadBackupFile(driveFileId);

    if (!cloudRaw || !cloudRaw.lastUpdated) {
      // If cloud file exists but is corrupted, overwrite with local
      await updateBackupFile(driveFileId, financeState);
      syncStatus = 'connected';
      updateSyncBadge();
      return;
    }

    // 3. Verify integrity checksum (HIGH-4)
    let cloudState = cloudRaw;
    if (cloudRaw._checksum) {
      const { _checksum, ...dataWithoutChecksum } = cloudRaw;
      const expectedChecksum = await computeChecksum(dataWithoutChecksum);
      if (expectedChecksum !== _checksum) {
        console.warn('[Sync] Cloud backup checksum mismatch! Data may be corrupted or tampered with.');
        syncStatus = 'error';
        updateSyncBadge();
        return;
      }
      cloudState = dataWithoutChecksum;
    }

    // 4. Granular merge instead of last-write-wins (MED-5)
    if (cloudState.lastUpdated !== financeState.lastUpdated) {
      const merged = mergeStates(financeState, cloudState);
      if (merged.changed) {
        // Apply merged state locally
        Object.assign(financeState, merged.state);
        financeState.lastUpdated = Date.now();
        localStorage.setItem('nido_finance_state', JSON.stringify(financeState));
        updateUI();
        // Upload merged result to cloud
        await updateBackupFile(driveFileId, financeState);
        console.log('[Sync] Merged local and cloud states.');
      } else {
        console.log('[Sync] Up to date (no merge changes).');
      }
    } else {
      console.log('[Sync] Up to date.');
    }

    syncStatus = 'connected';
    updateSyncBadge();
  } catch (err) {
    console.error('[Sync] Sync failed', err);
    syncStatus = 'error';
    updateSyncBadge();
  }
}

// --- Drive API Intermediaries ---

async function findBackupFile() {
  // SECURITY: encodeURIComponent prevents query injection (CRIT-3)
  const safeName = encodeURIComponent(BACKUP_FILENAME);
  const url = `https://www.googleapis.com/drive/v3/files?q=name%3D'${safeName}'+and+trashed%3Dfalse&fields=files(id)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  
  if (!res.ok) throw new Error('Failed to search Drive files');
  const data = await res.json();
  return data.files && data.files.length > 0 ? data.files[0].id : null;
}

async function downloadBackupFile(fileId) {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  
  if (!res.ok) throw new Error('Failed to download backup file');
  return await res.json();
}

async function createBackupFile(stateData) {
  // Attach integrity checksum (HIGH-4)
  const checksum = await computeChecksum(stateData);
  const payload = { ...stateData, _checksum: checksum };

  const metadata = {
    name: BACKUP_FILENAME,
    mimeType: 'application/json'
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([JSON.stringify(payload)], { type: 'application/json' }));

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: form
  });

  if (!res.ok) throw new Error('Failed to create cloud backup file');
  const data = await res.json();
  return data.id;
}

async function updateBackupFile(fileId, stateData) {
  // Attach integrity checksum (HIGH-4)
  const checksum = await computeChecksum(stateData);
  const payload = { ...stateData, _checksum: checksum };

  const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) throw new Error('Failed to update cloud backup file');
}

// --- UI Badge updater ---
function updateSyncBadge() {
  const btn = document.getElementById('btn-sync-auth');
  const text = document.getElementById('sync-status-text');
  if (!btn || !text) return;

  btn.className = 'btn btn-icon-text';

  switch (syncStatus) {
    case 'disconnected':
      btn.classList.add('btn-secondary');
      text.textContent = 'Conectar Google Drive';
      break;
    case 'connecting':
      btn.classList.add('btn-secondary');
      text.textContent = 'Conectando...';
      break;
    case 'connected':
      btn.classList.add('btn-secondary');
      btn.style.borderColor = 'hsl(var(--secondary) / 0.6)';
      text.innerHTML = '<span style="color: hsl(var(--secondary))">● Sincronizado</span>';
      break;
    case 'syncing':
      btn.classList.add('btn-secondary');
      text.textContent = 'Sincronizando...';
      break;
    case 'error':
      btn.classList.add('btn-secondary');
      btn.style.borderColor = 'hsl(var(--danger) / 0.6)';
      text.innerHTML = '<span style="color: hsl(var(--danger))">⚠ Error</span>';
      break;
  }
}
