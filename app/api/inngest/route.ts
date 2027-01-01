import { serve } from 'inngest/next';
import { inngest } from '@/lib/inngest/client';
import {
  processTaskBackgroundJob,
  dailySyncScheduledJob,
} from '@/lib/inngest/functions';
import { autoMerge, autoPickup, runAgent } from '@/lib/inngest/pipeline';

// Create an API route that serves Inngest functions
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    processTaskBackgroundJob,
    dailySyncScheduledJob,
    runAgent,
    autoMerge,
    autoPickup,
  ],
});
