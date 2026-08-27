import { _supabase } from './supabaseClient.js';

const button = document.getElementById('build-bundle-btn');
const status = document.getElementById('bundle-status');
const apiUrl = (import.meta.env.VITE_BUNDLE_API_URL || '').replace(/\/$/, '');

button.addEventListener('click', async () => {
    if (!apiUrl) {
        status.textContent = 'Bundle service is not configured. Set VITE_BUNDLE_API_URL.';
        return;
    }
    button.disabled = true;
    status.textContent = 'Building bundle… This may take a few minutes.';
    try {
        const { data: { session } } = await _supabase.auth.getSession();
        if (!session?.access_token) throw new Error('Your session has expired. Sign in again.');
        const response = await fetch(`${apiUrl}/admin/build-gtfs-bundle`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || `Build failed (${response.status})`);
        status.textContent = `Created ${result.filename} (${result.compressed_size_bytes.toLocaleString()} bytes).`;
    } catch (error) {
        console.error('GTFS bundle build failed:', error);
        status.textContent = error.message || 'Unable to contact the bundle service.';
    } finally {
        button.disabled = false;
    }
});
