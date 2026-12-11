import { handle } from '../_lib/handler.js';
export const onRequest = ({ request, env }) => handle(request, env);
