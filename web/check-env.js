// Vite copies every variable that starts with VITE_ into JavaScript that anybody can read.
// So the build stops at a name that is not on this list. Add only values that may be public.
const PUBLIC = ['VITE_API_URL'];

export function checkEnv(env) {
  for (const name of Object.keys(env)) {
    if (name.startsWith('VITE_') && !PUBLIC.includes(name)) {
      throw new Error(`${name} would be public. Keep keys in the function. If it may be public, add it to web/check-env.js`);
    }
  }
  const url = env.VITE_API_URL || '';
  if (!/^https:\/\/[^/\s]+\/\S+$/.test(url) || url.includes('YOUR_')) {
    throw new Error('Set VITE_API_URL to the https address of your function, in web/.env.production');
  }
}
