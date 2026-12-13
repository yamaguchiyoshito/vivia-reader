// Compatibility entry point: benchmark the exact same public artifact as deployment.
import { stageSite } from '../build/stage-site.mjs';

console.log('Benchmark staging:', JSON.stringify(stageSite(process.argv[2] ?? '_benchmark_site')));
