import serverless from 'serverless-http';
import { createApiApp } from '../../src/server/createApiApp.ts';

const app = createApiApp();
const serverlessHandler = serverless(app);

type ServerlessEvent = Parameters<typeof serverlessHandler>[0];
type ServerlessContext = Parameters<typeof serverlessHandler>[1];

export const handler = async (event: ServerlessEvent, context: ServerlessContext) => {
  return serverlessHandler(event, context);
};
