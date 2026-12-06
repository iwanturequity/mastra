import { fetchOrgs } from './api.js';
import { loadCredentials, getCurrentOrgId, verifyToken } from './credentials.js';
import { API_TOKEN_UNVERIFIED_MESSAGE } from './login.js';

export async function whoamiAction() {
  const envToken = process.env.MASTRA_API_TOKEN;

  if (envToken) {
    // Check the token first: a revoked one would show as authenticated here,
    // then fail on the next command.
    if (!(await verifyToken(envToken))) {
      throw new Error(API_TOKEN_UNVERIFIED_MESSAGE);
    }
    const orgId = process.env.MASTRA_ORG_ID ?? (await getCurrentOrgId());
    console.info('\n  Authenticated via MASTRA_API_TOKEN');
    if (orgId) {
      console.info(`   Org: ${orgId}`);
    }
    console.info('');
    return;
  }

  const creds = await loadCredentials();
  if (!creds) {
    console.info('\nNot logged in. Run: mastra auth login\n');
    process.exit(1);
  }

  const orgId = await getCurrentOrgId();

  let orgName: string | null = null;
  try {
    const orgs = await fetchOrgs(creds.token);
    const match = orgs.find(o => o.id === orgId);
    if (match) orgName = match.name;
  } catch {
    // Couldn't fetch org name — that's fine, we'll show the ID
  }

  console.info(`\n  ${creds.user.email}`);
  console.info(`   User ID: ${creds.user.id}`);
  if (orgName) {
    console.info(`   Org: ${orgName} (${orgId})`);
  } else if (orgId) {
    console.info(`   Org: ${orgId}`);
  }
  console.info('');
}
