import { _supabase, isAdmin } from './supabaseClient.js';

const authScreen = document.getElementById('auth-screen');
const workstation = document.querySelector('.workstation');
const loginForm = document.getElementById('login-form');
const loginButton = document.getElementById('login-button');
const authMessage = document.getElementById('auth-message');
const signOutButton = document.getElementById('sign-out-btn');

function showLogin(message = '') {
    workstation.hidden = true;
    authScreen.hidden = false;
    authMessage.textContent = message;
}

function showEditor() {
    authScreen.hidden = true;
    workstation.hidden = false;
    window.dispatchEvent(new Event('gtfs-editor-visible'));
}

async function validateSession(session) {
    if (!session) {
        showLogin();
        return false;
    }

    try {
        if (!(await isAdmin(session.user.id))) {
            await _supabase.auth.signOut();
            showLogin('This account does not have administrator access.');
            return false;
        }
    } catch (error) {
        console.error('Administrator verification failed:', error);
        await _supabase.auth.signOut();
        showLogin(`Unable to verify administrator access: ${error.message || 'database request failed.'}`);
        return false;
    }

    showEditor();
    return true;
}

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    authMessage.textContent = '';
    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';
    const { data, error } = await _supabase.auth.signInWithPassword({
        email: document.getElementById('login-email').value.trim(),
        password: document.getElementById('login-password').value,
    });
    if (error) authMessage.textContent = error.message || 'Unable to sign in with those credentials.';
    else await validateSession(data?.session);
    loginButton.disabled = false;
    loginButton.textContent = 'Sign in';
});

signOutButton.addEventListener('click', () => _supabase.auth.signOut());

_supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => validateSession(session), 0);
});

const { data: { session } } = await _supabase.auth.getSession();
await validateSession(session);
