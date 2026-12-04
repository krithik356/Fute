const mongoose = require('mongoose');
const env = require('./config/env');
const app = require('./app');

mongoose
  .connect(env.MONGODB_URI)
  .then(() => app.listen(env.PORT, () => console.log(`Server listening on :${env.PORT}`)))
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
