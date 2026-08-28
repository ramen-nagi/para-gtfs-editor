import { updateStop, deleteStop } from './supabaseClient.js';
import { validateStop } from './stopEditor.js';
import { showConfirm } from './dialog.js';

export function createStopPopup(stop, marker, sequenceNumber, { onUpdated, onDeleted } = {}) {
    const container = document.createElement('div');
    container.style.minWidth = '220px';

    const view = document.createElement('div');
    if (sequenceNumber != null) {
        const sequence = document.createElement('strong');
        sequence.textContent = `Sequence #${sequenceNumber}`;
        view.append(sequence, document.createElement('br'));
    }
    const name = document.createElement('strong');
    name.textContent = stop.stop_name || 'Unknown stop';
    const id = document.createElement('code');
    id.textContent = stop.stop_id;
    const coordinates = document.createElement('small');
    coordinates.style.color = '#6b7280';
    coordinates.textContent = `${Number(stop.stop_lat).toFixed(5)}, ${Number(stop.stop_lon).toFixed(5)}`;
    view.append(name, document.createElement('br'), document.createTextNode('ID: '), id, document.createElement('br'), coordinates);

    const edit = document.createElement('div');
    edit.style.display = 'none';
    const nameInput = document.createElement('input');
    nameInput.value = stop.stop_name || '';
    nameInput.style.width = '100%';
    nameInput.style.marginBottom = '6px';
    const coordinatesInput = document.createElement('input');
    coordinatesInput.value = `${stop.stop_lat}, ${stop.stop_lon}`;
    coordinatesInput.style.width = '100%';
    coordinatesInput.style.marginBottom = '10px';
    const save = document.createElement('button');
    save.textContent = 'Save Changes';
    save.style.width = '100%';
    save.style.background = '#10b981';
    save.style.color = 'white';
    save.style.border = 'none';
    save.style.padding = '4px';
    save.style.cursor = 'pointer';
    edit.append('Edit Stop Name:', nameInput, document.createElement('br'), 'Coordinates (Lat, Lon):', coordinatesInput, save);
    let originalCoordinates = null;

    marker.on('dragend', async () => {
        const position = marker.getLatLng();
        coordinatesInput.value = `${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`;
        const previous = { lat: Number(stop.stop_lat), lon: Number(stop.stop_lon) };
        const success = await updateStop(stop.stop_id, stop.stop_name, position.lat, position.lng);
        if (success) {
            stop.stop_lat = position.lat;
            stop.stop_lon = position.lng;
            coordinates.textContent = `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`;
            onUpdated?.(stop);
        } else {
            marker.setLatLng([previous.lat, previous.lon]);
            coordinatesInput.value = `${previous.lat}, ${previous.lon}`;
        }
    });

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';
    actions.style.marginTop = '8px';
    const update = document.createElement('button');
    update.textContent = 'Update';
    const remove = document.createElement('button');
    remove.textContent = 'Delete';
    update.style.flex = '7';
    remove.style.flex = '3';
    actions.append(update, remove);
    container.append(view, edit, actions);

    update.addEventListener('click', () => {
        const editing = edit.style.display !== 'none';
        if (!editing) {
            originalCoordinates = { lat: Number(stop.stop_lat), lon: Number(stop.stop_lon) };
            marker.dragging.enable();
        } else {
            marker.dragging.disable();
            marker.setLatLng([originalCoordinates.lat, originalCoordinates.lon]);
            coordinatesInput.value = `${originalCoordinates.lat}, ${originalCoordinates.lon}`;
        }
        edit.style.display = editing ? 'none' : 'block';
        view.style.display = editing ? 'block' : 'none';
        update.textContent = editing ? 'Update' : 'Cancel';
    });
    save.addEventListener('click', async () => {
        const newName = nameInput.value.trim();
        const [lat, lon] = coordinatesInput.value.split(',').map(Number);
        const validation = validateStop(newName, lat, lon);
        if (!validation.valid) return alert(validation.error);
        save.disabled = true;
        const success = await updateStop(stop.stop_id, newName, lat, lon);
        if (success) {
            Object.assign(stop, { stop_name: newName, stop_lat: lat, stop_lon: lon });
            name.textContent = newName;
            coordinates.textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
            marker.setLatLng([lat, lon]);
            marker.dragging.disable();
            marker.closePopup();
            onUpdated?.(stop);
        }
        save.disabled = false;
    });
    remove.addEventListener('click', async () => {
        if (!await showConfirm(`Are you sure you want to permanently delete stop "${stop.stop_name}" (${stop.stop_id})?`, { title: 'Delete stop', type: 'warning', confirmText: 'Delete' })) return;
        remove.disabled = true;
        if (await deleteStop(stop.stop_id)) {
            marker.closePopup();
            onDeleted?.(stop);
        } else remove.disabled = false;
    });
    return container;
}
