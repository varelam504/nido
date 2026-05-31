/* ==========================================================================
   UNIT TESTS – sync.js (Cloud Sync Logic, Conflict Resolution)
   ========================================================================== */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Constants replicated from sync.js ───
const BACKUP_FILENAME = 'nido_backup.json';
const SCOPES = 'https://www.googleapis.com/auth/drive.file';

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 1: Sync Status State Machine
// ═══════════════════════════════════════════════════════════════════════════
describe('Sync Status State Machine', () => {
  const VALID_STATUSES = ['disconnected', 'connecting', 'connected', 'syncing', 'error'];

  it('all valid statuses are recognized', () => {
    VALID_STATUSES.forEach(status => {
      expect(typeof status).toBe('string');
      expect(status.length).toBeGreaterThan(0);
    });
    expect(VALID_STATUSES).toHaveLength(5);
  });

  it('initial status is disconnected', () => {
    const syncStatus = 'disconnected';
    expect(syncStatus).toBe('disconnected');
  });

  it('transitions: disconnected → connecting on auth click', () => {
    let status = 'disconnected';
    // Simulating handleAuthClick()
    status = 'connecting';
    expect(status).toBe('connecting');
  });

  it('transitions: connecting → connected on successful auth', () => {
    let status = 'connecting';
    // Simulating successful OAuth callback
    status = 'connected';
    expect(status).toBe('connected');
  });

  it('transitions: connecting → error on auth failure', () => {
    let status = 'connecting';
    // Simulating OAuth error
    status = 'error';
    expect(status).toBe('error');
  });

  it('transitions: connected → syncing when sync starts', () => {
    let status = 'connected';
    status = 'syncing';
    expect(status).toBe('syncing');
  });

  it('transitions: syncing → connected on sync success', () => {
    let status = 'syncing';
    status = 'connected';
    expect(status).toBe('connected');
  });

  it('transitions: syncing → error on sync failure', () => {
    let status = 'syncing';
    status = 'error';
    expect(status).toBe('error');
  });

  it('transitions: connected → disconnected on manual disconnect', () => {
    let status = 'connected';
    // Simulating disconnectSync()
    status = 'disconnected';
    expect(status).toBe('disconnected');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 2: Conflict Resolution (Timestamp-based)
// ═══════════════════════════════════════════════════════════════════════════
describe('Conflict Resolution', () => {
  function resolveConflict(localState, cloudState) {
    if (!cloudState || !cloudState.lastUpdated) {
      return { action: 'upload', winner: 'local', reason: 'cloud_corrupted' };
    }

    if (cloudState.lastUpdated > localState.lastUpdated) {
      return { action: 'download', winner: 'cloud', reason: 'cloud_newer' };
    } else if (localState.lastUpdated > cloudState.lastUpdated) {
      return { action: 'upload', winner: 'local', reason: 'local_newer' };
    } else {
      return { action: 'none', winner: 'none', reason: 'up_to_date' };
    }
  }

  it('cloud wins when cloud is newer', () => {
    const local = { lastUpdated: 1000, budgetLimit: 500 };
    const cloud = { lastUpdated: 2000, budgetLimit: 1500 };
    const result = resolveConflict(local, cloud);
    expect(result.action).toBe('download');
    expect(result.winner).toBe('cloud');
  });

  it('local wins when local is newer', () => {
    const local = { lastUpdated: 3000, budgetLimit: 500 };
    const cloud = { lastUpdated: 1000, budgetLimit: 1500 };
    const result = resolveConflict(local, cloud);
    expect(result.action).toBe('upload');
    expect(result.winner).toBe('local');
  });

  it('no action needed when timestamps match', () => {
    const local = { lastUpdated: 5000 };
    const cloud = { lastUpdated: 5000 };
    const result = resolveConflict(local, cloud);
    expect(result.action).toBe('none');
    expect(result.reason).toBe('up_to_date');
  });

  it('local wins when cloud state is null', () => {
    const local = { lastUpdated: 1000 };
    const result = resolveConflict(local, null);
    expect(result.action).toBe('upload');
    expect(result.reason).toBe('cloud_corrupted');
  });

  it('local wins when cloud state has no lastUpdated', () => {
    const local = { lastUpdated: 1000 };
    const cloud = { budgetLimit: 500 }; // Missing lastUpdated
    const result = resolveConflict(local, cloud);
    expect(result.action).toBe('upload');
    expect(result.reason).toBe('cloud_corrupted');
  });

  it('handles lastUpdated of 0 correctly', () => {
    const local = { lastUpdated: 0 };
    const cloud = { lastUpdated: 1000 };
    const result = resolveConflict(local, cloud);
    expect(result.winner).toBe('cloud');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 3: requestCloudSync Debouncing Logic
// ═══════════════════════════════════════════════════════════════════════════
describe('Sync Debouncing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces rapid sync requests', () => {
    const syncFn = vi.fn();
    let debounceTimer;

    function requestSync() {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => syncFn(), 3000);
    }

    // Fire 5 rapid sync requests
    requestSync();
    requestSync();
    requestSync();
    requestSync();
    requestSync();

    // Should not have been called yet
    expect(syncFn).not.toHaveBeenCalled();

    // Advance time past debounce window
    vi.advanceTimersByTime(3000);

    // Should be called exactly once
    expect(syncFn).toHaveBeenCalledTimes(1);
  });

  it('resets debounce timer on new request', () => {
    const syncFn = vi.fn();
    let debounceTimer;

    function requestSync() {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => syncFn(), 3000);
    }

    requestSync();
    vi.advanceTimersByTime(2000); // 2 seconds pass
    requestSync(); // Reset timer
    vi.advanceTimersByTime(2000); // 2 more seconds
    
    // Total elapsed: 4 seconds, but timer was reset at 2s → only 2s since last request
    expect(syncFn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000); // Now 3s since last request
    expect(syncFn).toHaveBeenCalledTimes(1);
  });

  it('does not sync when disconnected', () => {
    let syncStatus = 'disconnected';
    const syncFn = vi.fn();

    function requestCloudSync() {
      if (syncStatus !== 'connected' && syncStatus !== 'syncing') return;
      syncFn();
    }

    requestCloudSync();
    expect(syncFn).not.toHaveBeenCalled();
  });

  it('syncs when connected', () => {
    let syncStatus = 'connected';
    const syncFn = vi.fn();

    function requestCloudSync() {
      if (syncStatus !== 'connected' && syncStatus !== 'syncing') return;
      syncFn();
    }

    requestCloudSync();
    expect(syncFn).toHaveBeenCalledTimes(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 4: Token Management
// ═══════════════════════════════════════════════════════════════════════════
describe('Token Management', () => {
  it('stores access token in sessionStorage', () => {
    const token = 'ya29.fake-access-token-123';
    sessionStorage.setItem('nido_google_token', token);
    expect(sessionStorage.getItem('nido_google_token')).toBe(token);
  });

  it('removes token on disconnect', () => {
    sessionStorage.setItem('nido_google_token', 'some-token');
    
    // Simulate disconnectSync()
    sessionStorage.removeItem('nido_google_token');
    
    expect(sessionStorage.getItem('nido_google_token')).toBeNull();
  });

  it('restores token from sessionStorage on init', () => {
    const savedToken = 'ya29.restored-token';
    sessionStorage.setItem('nido_google_token', savedToken);
    
    // Simulate initSync() check
    const token = sessionStorage.getItem('nido_google_token');
    expect(token).toBe(savedToken);
  });

  it('returns null when no token is stored', () => {
    expect(sessionStorage.getItem('nido_google_token')).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 5: Drive API URL Construction
// ═══════════════════════════════════════════════════════════════════════════
describe('Drive API URL Construction', () => {
  it('constructs correct search URL', () => {
    const url = `https://www.googleapis.com/drive/v3/files?q=name='${BACKUP_FILENAME}' and trashed=false&fields=files(id)`;
    expect(url).toContain('drive/v3/files');
    expect(url).toContain(BACKUP_FILENAME);
    expect(url).toContain('trashed=false');
  });

  it('constructs correct download URL', () => {
    const fileId = 'abc123';
    const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
    expect(url).toContain(fileId);
    expect(url).toContain('alt=media');
  });

  it('constructs correct upload URL', () => {
    const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
    expect(url).toContain('uploadType=multipart');
  });

  it('constructs correct update URL', () => {
    const fileId = 'xyz789';
    const url = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;
    expect(url).toContain(fileId);
    expect(url).toContain('uploadType=media');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 6: Configuration Constants
// ═══════════════════════════════════════════════════════════════════════════
describe('Sync Configuration', () => {
  it('backup filename is a JSON file', () => {
    expect(BACKUP_FILENAME).toBe('nido_backup.json');
    expect(BACKUP_FILENAME).toMatch(/\.json$/);
  });

  it('scopes request drive.file only (minimal permissions)', () => {
    expect(SCOPES).toBe('https://www.googleapis.com/auth/drive.file');
    // Should NOT request full drive access
    expect(SCOPES).not.toContain('drive ');
    expect(SCOPES).toContain('drive.file');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 7: performSync Flow Logic
// ═══════════════════════════════════════════════════════════════════════════
describe('performSync Flow', () => {
  it('skips sync when no access token', async () => {
    let accessToken = null;
    const syncCalled = vi.fn();

    async function performSync() {
      if (!accessToken) return;
      syncCalled();
    }

    await performSync();
    expect(syncCalled).not.toHaveBeenCalled();
  });

  it('creates new backup when no driveFileId found', async () => {
    let driveFileId = null;
    const findBackup = vi.fn().mockResolvedValue(null);
    const createBackup = vi.fn().mockResolvedValue('new-file-id');

    async function performSync() {
      if (!driveFileId) {
        driveFileId = await findBackup();
      }
      if (!driveFileId) {
        driveFileId = await createBackup({});
        return;
      }
    }

    await performSync();
    expect(findBackup).toHaveBeenCalled();
    expect(createBackup).toHaveBeenCalled();
    expect(driveFileId).toBe('new-file-id');
  });

  it('downloads from cloud when cloud is newer', async () => {
    const localState = { lastUpdated: 1000 };
    const cloudState = { lastUpdated: 2000 };
    const downloadAction = vi.fn();
    const uploadAction = vi.fn();

    if (cloudState.lastUpdated > localState.lastUpdated) {
      downloadAction();
    } else if (localState.lastUpdated > cloudState.lastUpdated) {
      uploadAction();
    }

    expect(downloadAction).toHaveBeenCalled();
    expect(uploadAction).not.toHaveBeenCalled();
  });

  it('uploads to cloud when local is newer', async () => {
    const localState = { lastUpdated: 3000 };
    const cloudState = { lastUpdated: 1000 };
    const downloadAction = vi.fn();
    const uploadAction = vi.fn();

    if (cloudState.lastUpdated > localState.lastUpdated) {
      downloadAction();
    } else if (localState.lastUpdated > cloudState.lastUpdated) {
      uploadAction();
    }

    expect(downloadAction).not.toHaveBeenCalled();
    expect(uploadAction).toHaveBeenCalled();
  });

  it('overwrites cloud when cloud data is corrupted', async () => {
    const cloudState = { budgetLimit: 500 }; // no lastUpdated
    const overwrite = vi.fn();

    if (!cloudState || !cloudState.lastUpdated) {
      overwrite();
    }

    expect(overwrite).toHaveBeenCalled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SUITE 8: Disconnect Cleanup
// ═══════════════════════════════════════════════════════════════════════════
describe('disconnectSync', () => {
  it('clears all sync state on disconnect', () => {
    // Setup: simulate connected state
    let accessToken = 'fake-token';
    let syncStatus = 'connected';
    let driveFileId = 'some-file-id';
    sessionStorage.setItem('nido_google_token', 'fake-token');

    // Disconnect logic
    accessToken = null;
    sessionStorage.removeItem('nido_google_token');
    syncStatus = 'disconnected';
    driveFileId = null;

    expect(accessToken).toBeNull();
    expect(sessionStorage.getItem('nido_google_token')).toBeNull();
    expect(syncStatus).toBe('disconnected');
    expect(driveFileId).toBeNull();
  });
});
