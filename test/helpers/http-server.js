const { createServer } = require('node:http');

function listen(server) {
  return new Promise((resolve, reject) => {
    const listeningServer = server.listen(0, '127.0.0.1', () => {
      listeningServer.off('error', reject);
      resolve(listeningServer);
    });
    listeningServer.once('error', reject);
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function startTestServer(app) {
  const server = await listen(typeof app.listen === 'function' ? app : createServer(app));

  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => close(server),
  };
}

module.exports = {
  startTestServer,
};
