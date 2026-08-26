import { required, tripIds } from './validation.js';

export function validateNewRoute(routeName, ids) {
    const nameResult = required(routeName, 'Route name');
    return nameResult.valid ? tripIds(ids) : nameResult;
}
