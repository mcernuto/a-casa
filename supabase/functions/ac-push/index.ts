import webpush from 'npm:web-push@3.6.7';
import { createHandler } from './handler.js';

// Custom family capability and webhook authentication are both checked by the handler.
Deno.serve(createHandler({ env: name => Deno.env.get(name), send: (...args) => webpush.sendNotification(...args) }));
