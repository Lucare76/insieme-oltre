import test from "node:test";
import assert from "node:assert/strict";
import {membershipYearKey,currentMembershipYear,membershipYearLabel,membershipPeriodStart,membershipPeriodEnd,membershipDateInPeriod,membershipYearOptions} from "../lib/membershipPeriod.ts";
test("2026/27 ha una sola chiave, 2026, anche per il 2027",()=>{
 assert.equal(currentMembershipYear("2026-12-31"),2026);
 assert.equal(currentMembershipYear("2027-01-01"),2026);
 assert.equal(currentMembershipYear("2027-12-31"),2026);
 assert.equal(currentMembershipYear("2028-01-01"),2028);
 assert.equal(membershipYearKey(2027),2026);
 assert.equal(membershipYearLabel(2026),"2026/27");
 assert.equal(membershipYearLabel(2027),"2026/27");
 assert.equal(membershipYearLabel(2028),"2028");
 assert.equal(membershipPeriodStart(2026),"2026-10-17");
 assert.equal(membershipPeriodEnd(2026),"2027-12-31");
 assert.equal(membershipDateInPeriod(2026,"2027-12-31"),true);
 assert.equal(membershipDateInPeriod(2026,"2028-01-01"),false);
 assert.equal(membershipDateInPeriod(2026,"2026-10-16"),false);
 assert.equal(membershipDateInPeriod(2028,"2028-12-31"),true);
 for (const date of ["2026-12-30","2027-01-01","2027-12-31","2028-01-01"]) {
  const options=membershipYearOptions(date);
  assert.ok(options.includes(2026));
  assert.ok(!options.includes(2027));
  assert.equal(new Set(options).size,options.length);
 }
 assert.deepEqual(membershipYearOptions("2026-12-31",false),[2026]);
 assert.deepEqual(membershipYearOptions("2027-12-31",false),[2026,2028]);
});
