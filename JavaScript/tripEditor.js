import { stopSequence } from './validation.js';

export function validateTripStopIds(ids) {
    return stopSequence(ids);
}
