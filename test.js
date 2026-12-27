'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter, once} = require('node:events');

test('share login, restrict requests to Tado and avoid logging credentials', async t => {
    const axios = require('axios');
    const requests = [];
    const original = axios.defaults.adapter;
    t.after(() => { axios.defaults.adapter = original; });
    axios.defaults.adapter = async config => {
        requests.push(config.url);
        let data;
        if (config.url === 'https://login.tado.com/oauth2/device_authorize') {
            data = {device_code:'private', verification_uri_complete:'https://login.tado.com/verify?code=123', interval:0.01, expires_in:1};
        } else if (config.url === 'https://login.tado.com/oauth2/token') {
            data = {access_token:'secret', refresh_token:'refresh', expires_in:3600};
        } else {
            assert.equal(config.headers.Authorization, 'Bearer secret');
            if (config.url.endsWith('/error')) throw new Error('secret');
            data = {id:42};
        }
        return {data, status:200, headers:{}, config};
    };

    const types = {};
    let home, handler;
    require('./tado')({
        auth: {needsPermission: p => { assert.equal(p,'flows.write'); return () => {}; }},
        httpAdmin: {get: (route, permission, cb) => { handler = cb; }},
        nodes: {
            registerType: (name, ctor) => { types[name] = ctor; },
            getNode: () => home,
            createNode(node) {
                const events = new EventEmitter();
                node.on = events.on.bind(events);
                node.status = value => events.emit('state', value);
                node.send = msg => events.emit('output', msg);
                node.error = msg => events.emit('failure', msg);
                node.events = events;
                t.after(() => events.emit('close'));
            }
        }
    });
    home = new types['tado-home']({});
    const poll = path => new types.tado({path, interval:900});
    const first = poll('/me');
    const second = poll('homes/42');
    const outputs = [first,second].map(node => once(node.events,'output'));
    await new Promise(resolve => setImmediate(resolve));
    let pairing;
    handler({params:{id:'home'}},{json: data => { pairing = data; }});
    assert.deepEqual(pairing, {url:'https://login.tado.com/verify?code=123'});
    for (const [msg] of await Promise.all(outputs)) assert.deepEqual(msg,{payload:{id:42}});
    assert.deepEqual(requests.slice(0,2), ['https://login.tado.com/oauth2/device_authorize','https://login.tado.com/oauth2/token']);
    assert.deepEqual(requests.slice(2).sort(), ['https://my.tado.com/api/v2/homes/42','https://my.tado.com/api/v2/me']);
    for (const path of ['https://example.org','//example.org','../admin','%2e%2e/admin']) {
        await once(poll(path).events,'failure');
    }
    assert.equal(requests.length,4);
    const [message] = await once(poll('/error').events,'failure');
    assert.doesNotMatch(message,/secret/);
});
