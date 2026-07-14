// Workers shim for @vladfrangu/async_event_emitter.
//
// The real package eagerly evaluates a bundled copy of `node-inspect-extracted`
// at import time (only ever used to stringify errors), whose primordials shim
// runs `class extends <undefined>` under workerd and crashes the Worker at
// startup ("Super expression must either be null or a function").
//
// @discordjs/rest only needs `AsyncEventEmitter` as an EventEmitter base class
// (fire-and-forget `.emit`, optional `.on` listeners). node:events — available
// via `nodejs_compat` — provides exactly that, so we alias the package to this
// file in wrangler.jsonc.
import { EventEmitter } from "node:events";

export class AsyncEventEmitter extends EventEmitter {}

export default { AsyncEventEmitter };
