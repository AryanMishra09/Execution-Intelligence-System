import { mkdirSync, writeFileSync } from 'node:fs';
import { meetFromTranscript } from '../integrations/google-workspace/meet-format.ts';
import { meetFile, readProjectFile, transcriptFile } from '../integrations/simulated.ts';
import { MEETINGS } from './evaluation.ts';

/** Writes the synthetic Google Meet records again from the scripted transcripts. Run it after a transcript was changed. */
mkdirSync(new URL('../tests/fixtures/google-meet/', import.meta.url), { recursive: true });
for (const id of MEETINGS) writeFileSync(new URL(`../${meetFile(id)}`, import.meta.url), JSON.stringify(meetFromTranscript(readProjectFile(transcriptFile(id))), null, 2) + '\n');
console.log(`${MEETINGS.length} synthetic Google Meet records written to tests/fixtures/google-meet/`);
