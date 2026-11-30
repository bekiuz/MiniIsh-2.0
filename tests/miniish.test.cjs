const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const html = readFileSync(path.join(__dirname, "../index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
assert.ok(script, "MiniIsh inline application script must exist");

function createApp(saved = "[]") {
  const alerts = [];
  const elements = {
    title: { value: "" },
    desc: { value: "" },
    budget: { value: "" },
    type: { value: "Dizayn" },
    filter: { value: "all" },
    search: { value: "" },
    stats: { innerHTML: "" },
    list: { innerHTML: "" }
  };
  const localStorage = { miniJobs: saved };
  const context = {
    ...elements,
    localStorage,
    document: { getElementById: id => elements[id] },
    alert: message => alerts.push(message),
    confirm: () => true,
    Date,
    JSON,
    Number,
    String,
    Array,
    Math
  };
  vm.runInNewContext(script, context);
  return { app: context, elements, localStorage, alerts };
}

test("malformed stored task entries are ignored without breaking render", () => {
  const { elements } = createApp(JSON.stringify([
    null,
    { id: "bad", t: "x", d: "y", b: 1, type: "Dizayn" },
    { id: 1, t: "Valid", d: "Description", b: 100, type: "Dizayn", date: "30.11.2026" }
  ]));
  assert.match(elements.list.innerHTML, /Valid/);
  assert.doesNotMatch(elements.list.innerHTML, /undefined|NaN/);
});

test("invalid, fractional and negative budgets are rejected", () => {
  for (const value of ["not-a-number", "1.5", "-10"]) {
    const { app, elements, localStorage, alerts } = createApp();
    elements.title.value = "Logo";
    elements.desc.value = "Logo kerak";
    elements.budget.value = value;
    app.add();
    assert.equal(alerts.length, 1, value);
    assert.equal(JSON.parse(localStorage.miniJobs).length, 0, value);
  }
});

test("oversized task text is rejected", () => {
  const { app, elements, localStorage, alerts } = createApp();
  elements.title.value = "x".repeat(121);
  elements.desc.value = "Tavsif";
  elements.budget.value = "0";
  app.add();
  assert.equal(alerts.length, 1);
  assert.equal(JSON.parse(localStorage.miniJobs).length, 0);
});

test("stored task text, status and date are escaped before HTML rendering", () => {
  const { elements } = createApp(JSON.stringify([{
    id: 7,
    t: "<img src=x onerror=alert(1)>",
    d: "<script>alert(1)</script>",
    b: 100,
    type: "Dizayn",
    date: "<svg onload=alert(1)>",
    status: "<img src=x onerror=alert(2)>"
  }]));
  const rendered = elements.list.innerHTML;
  assert.doesNotMatch(rendered, /<img|<script|<svg/);
  assert.match(rendered, /&lt;img/);
  assert.match(rendered, /&lt;script/);
  assert.match(rendered, /&lt;svg/);
});

test("valid task is saved with a normalized safe budget", () => {
  const { app, elements, localStorage, alerts } = createApp();
  elements.title.value = "Logo dizayn";
  elements.desc.value = "Kichik biznes uchun";
  elements.budget.value = "250000";
  app.add();
  const saved = JSON.parse(localStorage.miniJobs);
  assert.equal(alerts.length, 0);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].b, 250000);
  assert.equal(saved[0].status, "Ochiq");
});
