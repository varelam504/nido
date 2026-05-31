/* ==========================================================================
   NIDO GOOGLE DRIVE SYNC MANAGER (OFFLINE-FIRST CLOUD SYNC)
   ========================================================================== */

import { financeState, updateStateFromCloud } from './main.js';

// Configuration
const CLIENT_ID = '354316104431-placeholder.apps.googleusercontent.com'; // User can replace with their own client ID easily!
const SCOPES = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FILENAME = 'nido_backup.json';

let tokenClient = null;
let accessToken = null;
let googleUser = null;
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

  // Load saved token from session storage if present (to persist session between reloads)
  const savedToken = sessionStorage.getItem('nido_google_token');
  if (savedToken) {
    accessToken = savedToken;
    syncStatus = 'connected';
    updateSyncBadge();
    
    // Auto-run initial sync
    setTimeout(performSync, 1000);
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

        accessToken = tokenResponse.access_token;
        sessionStorage.setItem('nido_google_token', accessToken);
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
  sessionStorage.removeItem('nido_google_token');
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
    const cloudState = await downloadBackupFile(driveFileId);

    if (!cloudState || !cloudState.lastUpdated) {
      // If cloud file exists but is corrupted, overwrite with local
      await updateBackupFile(driveFileId, financeState);
      syncStatus = 'connected';
      updateSyncBadge();
      return;
    }

    // 3. Resolve Conflict using Timestamps
    if (cloudState.lastUpdated > financeState.lastUpdated) {
      // Cloud is newer -> Update local
      console.log('[Sync] Cloud backup is newer. Updating local state.');
      updateStateFromCloud(cloudState);
    } else if (financeState.lastUpdated > cloudState.lastUpdated) {
      // Local is newer -> Update cloud
      console.log('[Sync] Local state is newer. Uploading to cloud.');
      await updateBackupFile(driveFileId, financeState);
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
  const url = `https://www.googleapis.com/drive/v3/files?q=name='${BACKUP_FILENAME}' and trashed=false&fields=files(id)`;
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
  const metadata = {
    name: BACKUP_FILENAME,
    mimeType: 'application/json'
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([JSON.stringify(stateData)], { type: 'application/json' }));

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
  const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(stateData)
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
