import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import swaggerUi from 'swagger-ui-express';

import predictRoutes from './predict/predict.routes.js';
import { checkMlHealth } from './predict/predict.service.js';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'development';

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'House Price Prediction API',
    version: '1.0.0',
    description: 'Node.js & Express API connected to the Python ML model.',
  },
  components: {
    securitySchemes: {
      BasicAuth: {
        type: 'http',
        scheme: 'basic',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Check Node.js and Python ML service health',
        responses: {
          200: { description: 'Both services are up' },
          503: { description: 'Python ML service is down' },
        },
      },
    },
    '/api/v1/predict': {
      post: {
        summary: 'Predict house price',
        security: [{ BasicAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              example: {
                sqft_living: 1800,
                bedrooms: 3,
                bathrooms: 2,
                floors: 1,
                yr_built: 1995,
                condition: 3,
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Predicted price',
            content: {
              'application/json': {
                example: {
                  success: true,
                  predicted_price: 383451.31,
                  currency: 'USD',
                },
              },
            },
          },
          400: { description: 'Validation error' },
          401: { description: 'Unauthorized' },
        },
      },
    },
  },
};

function basicAuth(req, res, next) {
  const expectedUser = process.env.API_USERNAME || 'admin';
  const expectedPass = process.env.API_PASSWORD || 'admin123';

  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="House Price API"');
    return res.status(401).json({ success: false, message: 'Authorization required' });
  }

  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const separatorIndex = decoded.indexOf(':');
  if (separatorIndex === -1) {
    return res.status(401).json({ success: false, message: 'Invalid Authorization header' });
  }

  const username = decoded.slice(0, separatorIndex);
  const password = decoded.slice(separatorIndex + 1);

  if (username !== expectedUser || password !== expectedPass) {
    return res.status(401).json({ success: false, message: 'Invalid username or password' });
  }

  return next();
}

app.use(express.json());

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'House Price Prediction API is running',
    docs: '/api-docs',
    health: '/health',
  });
});

app.get('/health', async (_req, res) => {
  const mlUp = await checkMlHealth();
  res.status(mlUp ? 200 : 503).json({
    success: mlUp,
    status: mlUp ? 'ok' : 'degraded',
    mlService: mlUp ? 'up' : 'down',
  });
});

app.get('/api-docs.json', (_req, res) => {
  res.json(openApiSpec);
});

app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customCssUrl: 'https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui.css',
    customJs: [
      'https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js',
      'https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-standalone-preset.js',
    ],
  }),
);
app.use('/api/v1/predict', basicAuth, predictRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON body' });
  }

  const status = err.statusCode || 500;
  if (status >= 500 && NODE_ENV !== 'test') {
    console.error(err);
  }

  return res.status(status).json({
    success: false,
    message: status === 500 ? 'Internal server error' : err.message,
  });
});

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)).toLowerCase() ===
    path.resolve(process.argv[1]).toLowerCase();

if (isMain) {
  const server = app.listen(PORT, HOST, async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Swagger docs: http://localhost:${PORT}/api-docs`);

    const mlUp = await checkMlHealth();
    console.log(
      mlUp
        ? 'Connected to Python ML service successfully'
        : 'Warning: Python ML service is not reachable yet (start python app.py)',
    );
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

export { app };
export default app;
