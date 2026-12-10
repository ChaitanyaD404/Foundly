import { advise } from '../src/assistant/recoveryAssistant.ts';
import { scenarios } from '../src/assistant/scenarios.ts';

const [scenario = 'match', ...words] = process.argv.slice(2);
if (!Object.hasOwn(scenarios, scenario)) {
  console.error('Usage: npm run agent -- [new|match|waiting] [question]');
  process.exitCode = 1;
} else {
  const answer = advise(scenarios[scenario], words.join(' '));
  console.log(JSON.stringify({ scenario, ...answer }, null, 2));
}
