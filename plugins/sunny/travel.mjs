// travel, Q5 (claudia): a tester asks for the next train between two cities; a travel tool runs and answers done.
// Public timetables only: nothing of the person's is sent.
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "When is the next train from Berlin to Hamburg?", /^travel_/), "travel tool");
