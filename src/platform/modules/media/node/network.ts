// A cloud agent's network often goes through a proxy it names in HTTPS_PROXY. Node's own fetch passes that by unless it's told
// to use it, so Media, which talks to its gateway from Node, tells it.
import http from 'node:http';

if (process.env.HTTPS_PROXY || process.env.https_proxy) http.setGlobalProxyFromEnv?.();
