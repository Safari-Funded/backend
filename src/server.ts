import app from "./app";
import { ENV } from "./config";
import { useLogger } from "./handlers";
const PORT = Number(ENV.PORT);

app.listen(PORT, () => {
  useLogger.info(`Server started. Running on http://localhost:${PORT}`);
});
