import "dotenv/config";
import app from "./app.js";

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT) || 8787;

app.listen(PORT, HOST, () => {
  console.log(`SmartSlice API listening on http://${HOST}:${PORT}`);
});
