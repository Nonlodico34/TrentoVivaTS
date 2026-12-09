import dotenv from "dotenv";
import path from "node:path";
import { createApp } from "./app";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const port = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(port, () => {
  console.log(`[trentoviva-backend] Server attivo su http://localhost:${port}`);
});
