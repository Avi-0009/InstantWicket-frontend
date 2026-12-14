const assert = require('node:assert/strict');
const test = require('node:test');
const { classifyChaos } = require('./chaos-diagnostics.cjs');

const scoring = 'http://127.0.0.1:18082/v1/scoring/ball';
function corsError(url, reason = 'CORS request did not succeed') {
    return {
        type: 'error',
        text: 'Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at ' +
            url + '. (Reason: ' + reason + '). Status code: (null).',
        location: { url: '', line: 0, column: 0 },
        stacks: [],
    };
}

function evidence() {
    const faults = ['after-server-200', 'before-forwarding'].map((phase, index) => ({
        id: String(index), url: scoring + '?iw_chaos_fault=' + index, phase,
        upstreamStatus: index === 0 ? 200 : null, aborted: true,
    }));
    return {
        faults,
        network: faults.map(fault => ({ method: 'POST', url: fault.url, error: 'NS_ERROR_FAILURE', faultId: fault.id })),
        consoleMessages: faults.map(fault => corsError(fault.url)),
        responses: [],
    };
}

test('only the recorded before-forward and post-200 aborts account for Firefox CORS diagnostics', () => {
    const result = classifyChaos('firefox', evidence());
    assert.equal(result.verifiedAbortPair, true);
    assert.deepEqual(result.failures, []);
    assert.deepEqual(result.unexpectedConsole, []);
    assert.deepEqual(result.expectedConsole.map(e => e.faultId), ['0', '1']);
});

test('the two wrapped messages captured by Firefox match only their confirmed delivery aborts', () => {
    const captured = [
        '[JavaScript Error: "Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://127.0.0.1:18082/v1/scoring/ball?iw_chaos_fault=24b07e9f-4020-4cfe-b9e1-c0bb013f1b04. (Reason: CORS request did not succeed). Status code: (null)."]',
        '[JavaScript Error: "Cross-Origin Request Blocked: The Same Origin Policy disallows reading the remote resource at http://127.0.0.1:18082/v1/scoring/ball?iw_chaos_fault=fed3d240-7c9e-48d7-9fb1-d4d10c06d833. (Reason: CORS request did not succeed). Status code: (null)."]',
    ];
    const input = evidence();
    const tags = ['24b07e9f-4020-4cfe-b9e1-c0bb013f1b04', 'fed3d240-7c9e-48d7-9fb1-d4d10c06d833'];
    input.faults.forEach((fault, index) => {
        fault.id = tags[index];
        fault.url = scoring + '?iw_chaos_fault=' + fault.id;
        input.network[index].faultId = fault.id;
        input.network[index].url = fault.url;
        input.consoleMessages[index].text = captured[index];
    });
    const result = classifyChaos('firefox', input);
    assert.equal(result.verifiedAbortPair, true);
    assert.deepEqual(result.failures, []);
    assert.deepEqual(result.unexpectedConsole, []);
    assert.deepEqual(result.expectedConsole.map(event => event.faultId), tags);

    // The same format is still fatal without the exact marked request and failure.
    delete input.network[1].faultId;
    const uncorrelated = classifyChaos('firefox', input);
    assert.equal(uncorrelated.verifiedAbortPair, false);
    assert.equal(uncorrelated.failures.length, 1);
    assert.deepEqual(uncorrelated.unexpectedConsole.map(event => event.text), [captured[1]]);
});

test('a wrapped error for a different URL, reason, or HTTP response stays fatal', () => {
    const input = evidence();
    const wrap = text => `[JavaScript Error: "${text}"]`;
    input.consoleMessages = [
        { ...corsError(scoring), text: wrap(corsError(scoring).text) },
        { ...corsError(input.faults[0].url), text: wrap(corsError(input.faults[0].url, 'CORS preflight channel did not succeed').text) },
        { ...corsError(input.faults[1].url), text: wrap(corsError(input.faults[1].url).text.replace('(null)', '403')) },
    ];
    const result = classifyChaos('firefox', input);
    assert.equal(result.unexpectedConsole.length, 3);
    assert.deepEqual(result.expectedConsole, []);
});

test('an unmarked scoring failure is unexpected even with the same Firefox error and URL', () => {
    const input = evidence();
    input.network.push({method: 'POST', url: input.faults[0].url, error: 'NS_ERROR_FAILURE'});
    input.consoleMessages.push(corsError(scoring));
    const result = classifyChaos('firefox', input);
    assert.equal(result.failures.length, 1);
    assert.match(result.unexpectedConsole[0].text, /resource at .*\/scoring\/ball\./);
});

test('a browser console line requires the corresponding aborted Request to have failed', () => {
    const input = evidence();
    delete input.network[0].faultId;
    const result = classifyChaos('firefox', input);
    assert.equal(result.verifiedAbortPair, false);
    assert.equal(result.failures.length, 1);
    assert.equal(result.unexpectedConsole.length, 1);
});

test('a wrong CORS reason, unexpected console error, or duplicate report stays fatal', () => {
    const input = evidence();
    input.consoleMessages.push(corsError(input.faults[0].url));
    input.consoleMessages.push(corsError(input.faults[1].url, "CORS header 'Access-Control-Allow-Origin' missing"));
    input.consoleMessages.push({type: 'error', text: 'Unexpected JS error', location: {url: ''}, stacks: []});
    const result = classifyChaos('firefox', input);
    assert.equal(result.unexpectedConsole.length, 3);
});

test('an application Error stack is not classified as a native network diagnostic', () => {
    const input = evidence();
    input.consoleMessages[0].stacks = ['Error: app failure\n    at reportError (/src/scoring.ts:3:8)'];
    assert.equal(classifyChaos('firefox', input).unexpectedConsole.length, 1);
});

test('unexpected HTTP errors and cancelled writes still fail', () => {
    const input = evidence();
    input.network.push({method: 'POST', url: scoring, error: 'NS_BINDING_ABORTED'});
    const msg = {type: 'error', text: 'Failed to load resource: the server responded with a status of 409', location: {url: scoring}, stacks: []};
    input.consoleMessages.push(msg);
    const result = classifyChaos('firefox', input);
    assert.equal(result.failures.length, 1);
    assert.equal(result.unexpectedConsole.length, 1);
});

test('WebKit abort reports and the observed receipt 404 are recognized independently', () => {
    const input = evidence();
    input.network.forEach(event => { event.error = 'Blocked by Web Inspector'; });
    const path = '/v1/scoring/innings/fixture-innings/requests/fixture-request';
    const url = 'http://127.0.0.1:18082' + path;
    input.responses.push({url, method:'GET', path, status:404});
    input.consoleMessages = [{
        type: 'error', text: 'Failed to load resource: the server responded with a status of 404 (Not Found)',
        location: {url}, stacks: [],
    }];
    const result = classifyChaos('webkit', input);
    assert.equal(result.verifiedAbortPair, true);
    assert.deepEqual(result.failures, []);
    assert.deepEqual(result.unexpectedConsole, []);
});
