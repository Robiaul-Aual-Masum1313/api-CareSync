import "dotenv/config";
import app from "./app.js";

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 5000);
  app.listen(port, () => console.log(`CareSync API listening on port ${port}`));
}

export default app;
