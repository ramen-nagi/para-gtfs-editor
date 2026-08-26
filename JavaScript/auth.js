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
    if (!session || !(await isAdmin(session.user.id))) {
        if (session) await _supabase.auth.signOut();
        showLogin(session ? 'This account does not have administrator access.' : '');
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
    if (error || !(await validateSession(data?.session))) {
        if (error) authMessage.textContent = 'Unable to sign in with those credentials.';
    }
    loginButton.disabled = false;
    loginButton.textContent = 'Sign in';
});

signOutButton.addEventListener('click', () => _supabase.auth.signOut());

_supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => validateSession(session), 0);
});

const { data: { session } } = await _supabase.auth.getSession();
await validateSession(session);
