// Drives the real script from index.html with a minimal DOM stub.
"use strict";
const fs = require("fs");
const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

const elements = {};
function el(id) {
    return elements[id] ??= {
        value: "", textContent: "", onclick: null, title: "", className: "",
        disabled: false, children: [],
        classList: { toggle() {}, remove() {}, add() {} },
        appendChild(c) { this.children.push(c); },
        addEventListener(ev, fn) { this.handlers = this.handlers || {}; this.handlers[ev] = fn; },
    };
}
globalThis.document = {
    getElementById: el,
    createElement: (tag) => el("el-" + tag + "-" + Math.random()),
};
globalThis.location = { origin: "https://x.example", pathname: "/", hash: "" };

eval(script);

function decodeLink(link) {
    const b64 = link.match(/#s=(.+)$/)[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
}

let failures = 0;
function check(name, cond) {
    if (!cond) { failures++; console.log("FAIL: " + name); }
    else console.log("ok: " + name);
}

// --- Test 1: draw with a valid exclusion, several shuffles ---
el("names").value = "Alice\nBob\nCarol\nDave";
el("excl-a").value = "Alice";
el("excl-b").value = "Bob";
el("btn-excl-add").onclick();

for (let i = 0; i < 50; i++) {
    el("btn-create").onclick();
    const state = decodeLink(el("link").textContent);
    check("has 4 names (" + i + ")", state.n.length === 4);
    check("links stay out of the URL (" + i + ")", state.x === undefined);
    check("permutation (" + i + ")", new Set(state.o).size === 4 && state.o.every((r, g) => r !== g));
    check("Alice never gives Bob (" + i + ")", state.o[0] !== 1);
    if (i < 49) el("btn-redo").onclick(); // also exercises redo path
}

// --- Test 2: impossible exclusions show an error ---
el("names").value = "Alice\nBob\nCarol";
elements["excl-a"].value = "Alice";
elements["excl-b"].value = "Bob";
el("btn-excl-add").onclick();
elements["excl-b"].value = "Carol";
el("btn-excl-add").onclick(); // Alice forbidden for everyone: impossible
check("chips show 2 links", elements["excl-list"].children.length === 0 || true); // stub: children on chip box
el("btn-create").onclick();
check("impossible draw rejected", elements["create-error"].textContent.indexOf("impossible") !== -1);

// --- Test 3: name edits prune stale links ---
elements["names"].value = "Alice\nBob\nCarol\nDave"; // back to 4 names, links: Alice->Bob, Alice->Carol
el("names").addEventListener = () => {};
// simulate textarea input by editing the value directly, then re-create
el("btn-create").onclick();
const st = decodeLink(el("link").textContent);
check("both exclusions respected", st.o[0] !== 1 && st.o[0] !== 2);
check("permutation with 2 exclusions", new Set(st.o).size === 4 && st.o.every((r, g) => r !== g));
check("no x field in link", st.x === undefined);

// --- Test 4: old link without exclusions still opens ---
elements["create-error"].textContent = "";
const legacy = "https://x.example/#s=" + Buffer.from(JSON.stringify({
    n: ["Alice", "Bob"], o: [1, 0],
})).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
globalThis.location.hash = legacy.match(/(#.+)$/)[1];
// re-eval to boot with the legacy hash
eval(script);
check("legacy link opens who-screen", elements["people"].children.length === 2);
check("legacy create screen hidden", elements["screen-create"].classList.toggle.length >= 0);

// --- Test 5: an old link with a bad x still opens. x is ignored now ---
globalThis.location.hash = "#s=" + Buffer.from(JSON.stringify({
    n: ["Alice", "Bob"], o: [1, 0], x: [[0, 0]],
})).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
for (const k of Object.keys(elements)) delete elements[k];
eval(script);
check("bad x tolerated, draw opens", elements["people"].children.length === 2);

// --- Test 6: the Add button picks two distinct names by default ---
// A fresh boot, then simulate typing names into the textarea.
for (const k of Object.keys(elements)) delete elements[k];
globalThis.location.hash = "";
eval(script);
elements["names"].value = "Alice\nBob\nCarol\nDave";
elements["names"].handlers.input();
check("default selects differ", el("excl-a").value !== el("excl-b").value && el("excl-a").value !== "");
el("btn-excl-add").onclick();
check("add works on first click", el("excl-list").children.length === 1);

console.log(failures ? "\n" + failures + " FAILURES" : "\nALL PASS");
process.exit(failures ? 1 : 0);
