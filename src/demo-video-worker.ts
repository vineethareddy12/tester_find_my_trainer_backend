import { setTimeout as wait } from 'node:timers/promises';
import { prisma } from './config/database';
import { processNextDemo } from './modules/trainer/demo-videos/demo-videos.worker';

let stopping = false;
process.once('SIGINT', () => { stopping = true; });
process.once('SIGTERM', () => { stopping = true; });

async function main() {
  console.log('Demo video worker ready');
  try {
    while (!stopping) {
      try {
        if (!await processNextDemo()) await wait(2_000);
      } catch (error) {
        console.error('Unable to claim demo processing job', error instanceof Error ? error.name : 'unknown');
        await wait(5_000);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
