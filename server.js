// Entry point kept at the repository root so existing Render services that run
// `node server.js` keep working. The application lives in backend/src.
import('./backend/src/index.js').catch((error) => {
  console.error(error);
  process.exit(1);
});
