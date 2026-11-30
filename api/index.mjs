let cachedApp = null;

export default async function handler(req, res) {
  try {
    if (!cachedApp) {
      const { createApiApp } = await import('./_app.mjs');
      cachedApp = createApiApp();
    }

    await new Promise((resolve, reject) => {
      const cleanup = () => {
        res.off('finish', onFinish);
        res.off('close', onClose);
      };
      const onFinish = () => {
        cleanup();
        resolve();
      };
      const onClose = () => {
        cleanup();
        resolve();
      };

      res.once('finish', onFinish);
      res.once('close', onClose);

      try {
        cachedApp(req, res, (err) => {
          cleanup();
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      } catch (err) {
        cleanup();
        reject(err);
      }
    });
  } catch (err) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
}
