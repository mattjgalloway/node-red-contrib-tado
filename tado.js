'use strict';
const { Tado } = require('node-tado-client');

function apiPath(path) {
    const relative = path.replace(/^\/(?!\/)/, '').replace(/^api\/v2\//, '');
    if (!/^[a-zA-Z0-9_-]/.test(relative) || /[:\\#]|https|%2e|%2f|%5c|\.\./i.test(relative)) {
        throw new Error('Expected a relative Tado path');
    }
    return '/api/v2/' + relative;
}

module.exports = function(RED) {
    function TadoHome(config) {
        RED.nodes.createNode(this, config);
        const client = new Tado();
        let login;
        let closed = false;
        this.on('close', () => {
            closed = true;
            this.pairing = null;
        });

        const authenticate = async () => {
            const [verify, token] = await client.authenticate();
            try {
                if (!closed && verify) {
                    const url = new URL(verify.verification_uri_complete);
                    if (url.origin === 'https://login.tado.com') this.pairing = url.href;
                }
                await token;
            } finally {
                this.pairing = null;
            }
        };

        this.read = async path => {
            const url = apiPath(path);
            login ||= authenticate().catch(err => {
                login = null;
                throw err;
            });
            await login;
            if (closed) return;
            try {
                return await client.apiCall(url);
            } catch (err) {
                if (err.response?.status === 401 || err.constructor.name === 'InvalidRefreshToken') login = null;
                throw err;
            }
        };
    }
    RED.nodes.registerType('tado-home', TadoHome);

    RED.httpAdmin.get('/tado/:id/pair', RED.auth.needsPermission('flows.write'), (req, res) => {
        const home = RED.nodes.getNode(req.params.id);
        res.set?.('Cache-Control', 'no-store');
        res.json({url: home?.pairing || null});
    });

    function TadoNode(config) {
        RED.nodes.createNode(this, config);
        const home = RED.nodes.getNode(config.home);
        let timer;
        let closed = false;
        this.on('close', () => {
            closed = true;
            clearTimeout(timer);
        });

        const poll = async () => {
            try {
                this.status({fill:'yellow', shape:'ring', text:'connecting'});
                const payload = await home.read(config.path);
                if (closed) return;
                this.send({payload});
                this.status({});
            } catch {
                if (closed) return;
                this.error('Tado request failed. Check the path and account authorization.');
                this.status({fill:'red', shape:'dot', text:'error'});
            }
            if (!closed) timer = setTimeout(poll, (Number(config.interval) || 900) * 1000);
        };
        poll();
    }
    RED.nodes.registerType('tado', TadoNode);
};
