// What a model's input goes through, and a tool of your own with the same guarantees.
import assert from 'node:assert/strict';
import { checkInput, defineTool, ToolInputError, type ExponentialTool, type JsonSchema } from '@exponentialcms/ai-tools';
import { show } from '../_mock/site.js';

// checkInput lists every problem, so the model can correct all of them at once
const schema: JsonSchema = {
  type: 'object',
  properties: {
    nodeId: { type: 'integer', minimum: 1 },
    lang: { type: 'string', enum: ['eng-GB', 'ger-DE'] },
    tags: { type: 'array', items: { type: 'string', pattern: '^[a-z]+$' }, maxItems: 3 },
  },
  required: ['nodeId'],
  additionalProperties: false,
};
const problems = checkInput(schema, { nodeId: 0, lang: 'fr', tags: ['ok', 'NOT'], extra: true });
show(problems);
assert.deepEqual(problems, [
  'input.nodeId: at least 1',
  'input.lang: one of "eng-GB", "ger-DE"',
  'input.tags[1]: does not match ^[a-z]+$',
  'input.extra: not allowed',
]);
assert.deepEqual(checkInput(schema, { nodeId: 5 }), []);
assert.deepEqual(checkInput(schema, {}), ['input.nodeId: required']);

// defineTool wraps execute() with that check: your code never sees input the schema refuses
interface WeatherInput { city: string }
const weather: ExponentialTool<WeatherInput, { city: string; celsius: number }> = defineTool({
  name: 'weather_now',
  description: 'The temperature in a city, for recipes that depend on the season.',
  inputSchema: { type: 'object', properties: { city: { type: 'string', minLength: 2, maxLength: 60 } }, required: ['city'], additionalProperties: false },
  write: false,
  async execute(input) {
    return { city: input.city, celsius: 21 };
  },
});
assert.deepEqual(await weather.execute({ city: 'Oslo' }), { city: 'Oslo', celsius: 21 });
await assert.rejects(weather.execute({ city: 'X' }), (e) => {
  assert.ok(e instanceof ToolInputError);
  assert.equal(e.tool, 'weather_now');
  assert.deepEqual(e.problems, ['input.city: at least 2 characters']);
  return true;
});
