// Classify browser diagnostics only for the two deliberately aborted deliveries.
const abortErrors = {
    chromium: 'net::ERR_FAILED',
    firefox: 'NS_ERROR_FAILURE',
    webkit: 'Blocked by Web Inspector',
};

const readCancellation = new Set(['net::ERR_ABORTED', 'NS_BINDING_ABORTED', 'Load request cancelled']);

function expectedHTTP({ method, path, status }) {
    return (method === 'POST' && path === '/v1/auth/challenges/verify' && status === 400) ||
        (method === 'GET' && /^\/v1\/scoring\/innings\/[^/]+\/requests\/[^/]+$/.test(path) && status === 404) ||
        (method === 'POST' && path === '/v1/scoring/ball' && status === 409);
}

function injectedConsoleError(engine, message, fault) {
    if (message.stacks.length) return false;
    if (engine === 'firefox') {
        const prefix = 'Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at ';
        const reason = '. (Reason: CORS request did not succeed).';
        const base = prefix + fault.url + reason;
        const noResponse = base + ' Status code: (null).';
        // Firefox's console service wraps the captured native diagnostic.
        return message.text === base || message.text === noResponse ||
            message.text === `[JavaScript Error: "${noResponse}"]`;
    }
    if (engine === 'chromium') {
        return message.location.url === fault.url && message.text === 'Failed to load resource: net::ERR_FAILED';
    }
    return false;
}

function classifyChaos(engine, { faults, network, consoleMessages, responses }) {
    const matchedFaults = faults.filter(fault =>
        fault.aborted &&
        ((fault.phase === 'after-server-200' && fault.upstreamStatus === 200) ||
            (fault.phase === 'before-forwarding' && fault.upstreamStatus === null)) &&
        network.filter(event => event.faultId === fault.id &&
            event.method === 'POST' && event.url === fault.url && event.error === abortErrors[engine]).length === 1);
    const failures = network.filter(event => !matchedFaults.some(fault =>
        event.faultId === fault.id && event.method === 'POST' && event.url === fault.url && event.error === abortErrors[engine]) &&
        !(['GET', 'HEAD'].includes(event.method) && readCancellation.has(event.error)));

    const accounted = new Set();
    const unexpectedConsole = [];
    const expectedConsole = [];
    for (const message of consoleMessages.filter(message => message.type === 'error')) {
        const fault = matchedFaults.find(fault => !accounted.has(fault.id) && injectedConsoleError(engine, message, fault));
        if (fault) {
            accounted.add(fault.id);
            expectedConsole.push({ ...message, faultId: fault.id });
            continue;
        }
        const http = /^Failed to load resource: the server responded with a status of (400|404|409)(?: \([^)]+\))?$/.exec(message.text);
        if (http && !message.stacks.length && responses.some(event =>
            event.url === message.location.url && event.status === Number(http[1]) && expectedHTTP(event))) {
            expectedConsole.push(message);
            continue;
        }
        unexpectedConsole.push(message);
    }

    const phases = matchedFaults.map(fault => fault.phase).sort();
    const verifiedAbortPair = phases.length === 2 && phases[0] === 'after-server-200' && phases[1] === 'before-forwarding';
    return { verifiedAbortPair, failures, unexpectedConsole, expectedConsole };
}

module.exports = { classifyChaos };
