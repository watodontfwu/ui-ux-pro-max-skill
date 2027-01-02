// Node 22's test runner treats a positional directory argument (`node --test
// server/`) as a module path instead of searching it. Directory resolution
// looks for index.js, so this shim loads the real suite in index.test.mjs and
// keeps the documented verification command working.
import './index.test.mjs';
