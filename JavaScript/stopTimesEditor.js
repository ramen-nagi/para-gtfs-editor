// This file initializes and exports global engine operations for the UI table grid
window.GTFSEditor = {
    initializeTable: function(tableBody, globalTripIdInput, btnSubmitGtfs, saveCallback) {
        
        function reindexSequences() {
            const rows = tableBody.querySelectorAll('.editor-row');
            rows.forEach((row, index) => {
                const seqInput = row.querySelector('.input-sequence-display');
                if (seqInput) {
                    seqInput.value = index + 1;
                }
            });
        }

        function createEditorRow() {
            const tr = document.createElement('tr');
            tr.classList.add('editor-row');

            const tdSeq = document.createElement('td');
            tdSeq.classList.add('cell-center');
            const inputSeq = document.createElement('input');
            inputSeq.type = 'number';
            inputSeq.classList.add('input-sequence-display');
            inputSeq.readOnly = true;
            tdSeq.appendChild(inputSeq);

            const tdStop = document.createElement('td');
            const inputStop = document.createElement('input');
            inputStop.type = 'text';
            inputStop.classList.add('input-stop-id');
            inputStop.placeholder = 'Paste or type Stop ID here...';
            tdStop.appendChild(inputStop);

            const tdActions = document.createElement('td');
            tdActions.classList.add('cell-center', 'cell-actions');

            const btnInsert = document.createElement('button');
            btnInsert.type = 'button';
            btnInsert.classList.add('btn-action-insert');
            btnInsert.textContent = '+ Insert';

            const btnDelete = document.createElement('button');
            btnDelete.type = 'button';
            btnDelete.classList.add('btn-action-delete');
            btnDelete.textContent = '✕';

            tdActions.appendChild(btnInsert);
            tdActions.appendChild(btnDelete);

            tr.appendChild(tdSeq);
            tr.appendChild(tdStop);
            tr.appendChild(tdActions);

            inputStop.addEventListener('input', () => {
                const rows = tableBody.querySelectorAll('.editor-row');
                if (tr === rows[rows.length - 1] && inputStop.value.trim() !== '') {
                    appendNewTrailingRow();
                }
            });

            btnInsert.addEventListener('click', () => {
                const nextRow = createEditorRow();
                tr.insertAdjacentElement('afterend', nextRow);
                reindexSequences();
                nextRow.querySelector('.input-stop-id').focus();
            });

            btnDelete.addEventListener('click', () => {
                tr.remove();
                ensureTrailingBlankRow();
                reindexSequences();
            });

            return tr;
        }

        function appendNewTrailingRow() {
            const newRow = createEditorRow();
            tableBody.appendChild(newRow);
            reindexSequences();
        }

        function ensureTrailingBlankRow() {
            const rows = tableBody.querySelectorAll('.editor-row');
            if (rows.length === 0) {
                appendNewTrailingRow();
                return;
            }
            const lastRow = rows[rows.length - 1];
            const lastInput = lastRow.querySelector('.input-stop-id');
            if (lastInput && lastInput.value.trim() !== '') {
                appendNewTrailingRow();
            }
        }

        // Run Initial Setup Configuration
        appendNewTrailingRow();

        btnSubmitGtfs.addEventListener('click', async () => {
            const tripId = globalTripIdInput.value.trim();
            if (!tripId) {
                alert('Please assign a Global Trip ID before saving data.');
                globalTripIdInput.focus();
                return;
            }

            const rows = tableBody.querySelectorAll('.editor-row');
            const stopTimesPayload = [];

            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const sequence = parseInt(row.querySelector('.input-sequence-display').value, 10);
                const stopId = row.querySelector('.input-stop-id').value.trim();

                if (i === rows.length - 1 && !stopId) {
                    continue; // Skip the trailing row safely
                }

                if (!stopId) {
                    alert(`Row at Sequence ${sequence} contains an empty Stop ID.`);
                    return;
                }

                stopTimesPayload.push({
                    trip_id: tripId,
                    stop_sequence: sequence,
                    stop_id: stopId
                });
            }

            if (stopTimesPayload.length === 0) {
                alert('The grid layout is empty.');
                return;
            }

            await saveCallback(tripId, stopTimesPayload);
        });
    }
};