const express = require('express');
const path = require('path');

const app = express();
const PORT = 3498;

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`前端服务运行在 http://localhost:${PORT}`);
});
