# Share the Pie Server

Identifier: share-the-pie-server

Created: Sun Aug  3 08:59:23 UTC 2025

`server.js` is what pm2 runs on the server. It starts `api-server.js` and `socket-server.js` together, and stops both if either one exits so pm2 can restart them.
