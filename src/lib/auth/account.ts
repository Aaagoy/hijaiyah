import { isCommonEmailDomain } from "./email-domains";

/** The signed-in user's login email and sign-in methods ("email", "google"), from the session's JWT. */
export interface Account {
  email: string;
  providers: string[];
}

/** Accounts that use Google keep the email of their Google account: Google verified it. */
export function canChangeEmail(account: Account): boolean {
  return !account.providers.includes("google");
}

/** Email accounts made before migration 0011 may sit on a made-up domain: their owner is asked to change it. */
export function needsEmailChange(account: Account): boolean {
  return account.email !== "" && canChangeEmail(account) && !isCommonEmailDomain(account.email);
}
