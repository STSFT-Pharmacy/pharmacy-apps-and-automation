// node test.mjs
import assert from "node:assert";
import { readFileSync } from "node:fs";

const script = readFileSync(new URL("index.html", import.meta.url), "utf8").split("<script>")[1].split("</script>")[0];
const stub = () => ({});
const { load } = new Function("document", script + "; return { load };")({ getElementById: stub });

const rows = load('ListSchema={x}\n"Time","Ward","TTO","Patients"\n"2026-07-01 23:30:00","C30","2","1,000"\n"bad","C31","1","1"\n');
assert.equal(rows.length, 1);
assert.deepEqual([rows[0].day, rows[0].hour, rows[0].TTO, rows[0].Patients, rows[0].UQ], ["2026-07-02", "00:00", 2, 1000, null]);
assert.throws(() => load("a,b\n1,2"), /Missing columns/);
console.log("ok");
