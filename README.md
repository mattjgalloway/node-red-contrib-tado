# Tado node for Node-RED

This is a node for Node-RED to grab data from your Tado Smart Thermostat. Requires Node.js 22 or later and access to a Tado account.

## Installation

In your Node-RED directory:

```
npm install node-red-contrib-tado
```

## Usage

This package adds 1 input node and 1 configuration node to Node-RED.

### Account migration

Tado has retired password login. Remove old home configurations and any saved username and password fields from flows before sharing them. Secure the Node-RED editor with admin authentication.

1. Create a Tado home configuration, attach it to an input and deploy.
2. Reopen the home configuration while the input is connecting. Follow **Authorize on Tado** and approve the device in your browser.
3. Inputs using the same home share one login. Tokens stay in memory. Repeat authorization after restarting Node-RED or redeploying the home. If pairing expires, wait for the next poll or redeploy.

The input node comprises the following options:

  * **Home**: The Tado home, defined above.
  * **Path**: A relative Tado API v2 path such as `/me` or `/homes/123/zones`.
  * **Interval**: The interval, in seconds, between calls to the Tado API.

## License

MIT
