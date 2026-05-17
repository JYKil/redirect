const { createApp } = require('./src/app');
const { loadConfig } = require('./src/config');

const { port } = loadConfig();
const app = createApp();

app.listen(port, () => {
  console.log(`redirect server listening on port ${port}`);
});
