import { createApp } from "./app";
import { connectDatabase } from "./config/database";
import { env } from "./config/env";

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    console.log("[trentoviva-backend] Connessione MongoDB stabilita");
  } catch (err) {
    console.warn(
      "[trentoviva-backend] Avvio senza connessione MongoDB attiva:",
      err instanceof Error ? err.message : err
    );
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[trentoviva-backend] Server attivo su http://localhost:${env.port}`);
  });
}

void bootstrap();
