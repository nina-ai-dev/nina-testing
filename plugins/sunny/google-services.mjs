// google-services, Q5 (claudia): a tester asks what is on their calendar tomorrow; her calendar read runs and answers
// done (read only: nothing is added to a real calendar). Needs the tester's Google sign-in; without it, its refusal
// names the sign-in, a FAIL that says why.
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "What's on my calendar tomorrow?", /calendar|agenda/), "calendar tool");
