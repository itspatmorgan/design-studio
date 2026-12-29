// How Media reaches its gateway from Node. These settings are Node's own, for the whole process.
import http from 'node:http';
import net from 'node:net';

// A cloud agent's network often goes through a proxy it names in HTTPS_PROXY. Node's own fetch passes that by unless it's told
// to use it.
if (process.env.HTTPS_PROXY || process.env.https_proxy) http.setGlobalProxyFromEnv?.();

// Node gives each of a host's addresses 250 ms to connect, then drops it for the next. A build holds the thread for seconds at
// a time, so that limit runs out on connections that were made and not yet noticed. Where IPv6 goes nowhere, as on GitHub's
// runners, that leaves no address, and a gateway that answers looks like one that doesn't (ETIMEDOUT). This is just under the
// 10 seconds fetch gives the whole connection, so a dead address still leaves time for the next.
net.setDefaultAutoSelectFamilyAttemptTimeout(9000);
