# The prompt

Paste this into your coding agent, in an empty folder:

```text
Set up this React app in my Catalyst by Zoho project:
https://github.com/srinathpasupathi/catalyst-react-starter

1. Clone the repo. Read AGENTS.md and README.md before you change anything.
2. Check that Node.js is version 22 or later. Run "npm run setup" and "npm test". Stop if a test fails.
3. Check that the Catalyst CLI is installed and that I am logged in ("catalyst whoami"). If not, tell me what to run. Do not ask me for a password.
4. Show me my Catalyst projects ("catalyst project:list") and ask which one to use. Do not pick one yourself.
5. Walk me through the table Tips in the console: every column with its type, Mandatory and Is Unique, and no permissions for App User. Create it for me only if you have a tool for it, and show me the columns first.
6. Run "catalyst init" for the project I chose. Keep the catalyst.json from the repo.
7. Tell me that anybody can add tips, and what the daily limit does. Wait for my yes. Then run "catalyst deploy --only functions:tips_api" and open the printed address with /tips at the end. It must answer {"tips":[]}.
8. Put that address into web/.env.production. Ask me to open Slate in the console once and to click Start Exploring. Wait for my yes, then run "catalyst deploy slate tips-web".
9. The deploy prints the address of the web app. Tell me how to add its host name to Authorized Domains with CORS on. Do not add CORS headers to the code.
10. Ask me to publish a tip and to reload its page. If the reload gives a 404, replace BrowserRouter with HashRouter in web/src/main.jsx, and ask me before you deploy again.

If I ask you to deploy my own React app instead, follow "Make it yours" in the README. First look for keys in my code and for VITE_ variables that must not be public, and tell me what you found without showing the values.
```
