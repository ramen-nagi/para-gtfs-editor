import { coordinates, required } from './validation.js';

export function validateStop(stopName, lat, lon) {
    const nameResult = required(stopName, 'Stop name');
    return nameResult.valid ? coordinates(lat, lon) : nameResult;
}
