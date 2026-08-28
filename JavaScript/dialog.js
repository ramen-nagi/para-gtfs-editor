const queue = [];
let active = null;

function renderNext() {
    if (active || queue.length === 0) return;
    active = queue.shift();
    const modal = document.getElementById('app-dialog');
    const title = document.getElementById('app-dialog-title');
    const message = document.getElementById('app-dialog-message');
    const cancel = document.getElementById('app-dialog-cancel');
    const confirm = document.getElementById('app-dialog-confirm');
    modal.dataset.type = active.type;
    title.textContent = active.title;
    message.textContent = active.message;
    message.style.whiteSpace = 'pre-wrap';
    confirm.textContent = active.confirmText;
    cancel.textContent = active.cancelText;
    cancel.hidden = !active.isConfirm;
    modal.hidden = false;
    confirm.focus();

    const finish = value => {
        modal.hidden = true;
        active.resolve(value);
        active = null;
        renderNext();
    };
    confirm.onclick = () => finish(true);
    cancel.onclick = () => finish(false);
    modal.onkeydown = event => {
        if (event.key === 'Escape') finish(false);
        if (event.key === 'Enter') finish(true);
    };
}

function openDialog(options) {
    return new Promise(resolve => {
        queue.push({
            title: 'GTFS Editor',
            type: 'info',
            confirmText: 'OK',
            cancelText: 'Cancel',
            ...options,
            resolve,
        });
        renderNext();
    });
}

export function showAlert(message, options = {}) {
    return openDialog({ ...options, message: String(message), isConfirm: false });
}

export function showConfirm(message, options = {}) {
    return openDialog({ ...options, message: String(message), isConfirm: true });
}

window.showEditorAlert = (message, options) => void showAlert(message, options);
window.alert = (message) => void showAlert(message);
