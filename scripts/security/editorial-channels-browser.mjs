import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { editorialChannels, primaryEditorialChannelValues } from "../../src/lib/editorial/channels.ts";

const base = "http://127.0.0.1:3300";
const { chromium } = createRequire(resolve(process.env.EDITORIAL_BROWSER_TOOLS, "package.json"))("playwright");
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 950 }, timezoneId: "America/Sao_Paulo" });
const evidence = resolve(process.env.EDITORIAL_EVIDENCE_DIR ?? "editorial-evidence");
await mkdir(evidence, { recursive: true });
const page = await context.newPage();
const errors = [];
const writes = [];
page.on("pageerror", error => errors.push(error.message));

await page.addInitScript(() => {
  const user = { id: "00000000-0000-4000-8000-000000000002", aud: "authenticated" };
  localStorage.setItem("sb-127-auth-token", JSON.stringify({
    access_token: "synthetic-token", refresh_token: "synthetic-refresh",
    expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user,
  }));
});
await page.route("**/*", async route => {
  const url = new URL(route.request().url());
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS" };
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (url.origin === "http://127.0.0.1:54321") return route.fulfill({ json: [], headers: cors });
  if (url.origin !== base) return route.abort();
  if (url.pathname === "/api/team/directory") return route.fulfill({ json: { members: [] } });
  if (url.pathname === "/api/admin/clients") return route.fulfill({ json: { clients: [] } });
  if (url.pathname === "/api/admin/project/update") {
    assert.equal(route.request().method(), "PATCH");
    assert.equal(route.request().headers().authorization, "Bearer synthetic-token");
    const payload = route.request().postDataJSON();
    writes.push(payload);
    return route.fulfill({ json: { project: { data: payload.data, updated_at: new Date().toISOString() } } });
  }
  return route.continue();
});

const filterGroup = () => page.getByRole("group", { name: "Filtrar conteúdos por canal" });
const all = () => filterGroup().getByRole("button", { name: "Todos os canais" });
const choose = async channel => {
  if (primaryEditorialChannelValues.includes(channel.value)) {
    const filter = filterGroup().getByRole("button", { name: channel.label, exact: true });
    await filter.waitFor();
    await filter.locator("svg path").first().waitFor({ state: "attached" });
    assert.ok(await filter.locator("svg path").count(), channel.label);
    await filter.click();
    assert.equal(await filter.getAttribute("aria-pressed"), "true");
  } else {
    await filterGroup().getByRole("combobox", { name: "Outros canais editoriais" }).selectOption(channel.value);
  }
};
const rgb = hex => "rgb(" + hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(", ") + ")";
const checkCalendar = async (card, channel) => {
  await card.waitFor();
  const background = rgb(channel.background);
  const handle = await card.elementHandle();
  await page.waitForFunction(([node, expected]) => getComputedStyle(node).backgroundColor === expected,
    [handle, background], { timeout: 5000 });
  assert.equal(await card.evaluate(node => getComputedStyle(node).backgroundColor), background, channel.label);
  assert.equal(await card.locator("svg").evaluate(node => getComputedStyle(node).color), rgb(channel.color), channel.label);
  assert.ok(await card.locator("svg path").count() > 0, channel.label);
};
const screenshot = async file => page.screenshot({ path: resolve(evidence, file), fullPage: true });

try {
  for (const view of ["strategist", "client"]) {
    await page.goto(base + "/editorial-channel-qa?view=" + view);
    await all().waitFor();
    const calendar = page.locator(".rv-ui3-editorial-month");
    await calendar.waitFor();
    await screenshot(view + "-calendario.png");
    const longTitle = calendar.getByRole("button", { name: /Título sintético longo/ });
    assert.equal(await longTitle.locator(".truncate").evaluate(node => node.scrollWidth > node.clientWidth), true);
    await calendar.getByRole("button", { name: /Ver os 4 conteúdos de/ }).click();
    const popover = page.locator("section:popover-open");
    await popover.waitFor();
    assert.equal(await popover.getByRole("listitem").count(), 4);
    assert.equal(await popover.getByRole("listitem").locator("strong svg").count(), 4);
    await screenshot(view + "-popover.png");
    await popover.getByRole("button", { name: /LinkedIn · Conteúdo sintético/ }).click();
    await page.getByRole("dialog", { name: "Detalhes do conteúdo" }).getByRole("heading", { name: /LinkedIn · Conteúdo sintético/ }).waitFor();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();

    for (const channel of editorialChannels) {
      await choose(channel);
      const card = calendar.locator(".rv-ui3-calendar-entry").filter({ hasText: channel.label + " · " });
      await checkCalendar(card, channel);
      assert.equal(await calendar.locator(".rv-ui3-calendar-entry").count(), view === "strategist" && channel.icon === "rocket" ? 2 : 1);
      await page.getByRole("button", { name: "Lista", exact: true }).click();
      const row = page.getByRole("row").filter({ has: page.getByRole("button", { name: new RegExp("^" + channel.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " · ") }) });
      await row.waitFor();
      assert.equal(await row.locator("td button svg").first().evaluate(node => getComputedStyle(node).color), rgb(channel.color));
      await page.getByRole("button", { name: "Mês", exact: true }).click();
    }

    await all().click();
    await page.getByRole("button", { name: "Lista", exact: true }).click();
    await screenshot(view + "-lista.png");
    if (view === "client") {
      assert.equal(await page.getByRole("button", { name: "Novo conteúdo" }).count(), 0);
      assert.equal(await page.getByText("Canário privado").count(), 0);
      await page.getByRole("button", { name: "TikTok · Conteúdo sintético", exact: true }).click();
      const details = page.getByRole("dialog", { name: "Detalhes do conteúdo" });
      assert.equal(await details.getByRole("button", { name: /Editar conteúdo/ }).count(), 0);
      await details.getByRole("button", { name: "Fechar", exact: true }).click();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await choose(editorialChannels.at(-1));
    const overflow = await page.evaluate(() => {
      const viewport = document.documentElement.clientWidth;
      const width = document.documentElement.scrollWidth;
      const scroll = document.querySelector(".rv-ui3-editorial-task-list");
      return { viewport, width, scroll: [scroll?.clientWidth, scroll?.scrollWidth, scroll ? getComputedStyle(scroll).overflowX : null],
        elements: width <= viewport ? [] : Array.from(document.querySelectorAll("body *"))
          .filter(node => node.getBoundingClientRect().right > viewport + 1 && (getComputedStyle(node).position !== "static" || !node.parentElement?.closest(".rv-ui3-editorial-task-list")))
          .slice(0, 20).map(node => [node.tagName, String(node.className), Math.round(node.getBoundingClientRect().right)]) };
    });
    assert.ok(overflow.width <= overflow.viewport, view + " mobile page overflow: " + JSON.stringify(overflow));
    await page.screenshot({ path: resolve(evidence, view + "-mobile.png") });
    const scroller = page.locator(".rv-ui3-editorial-task-list");
    assert.ok(await scroller.evaluate(node => node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX === "auto"));
    await page.setViewportSize({ width: 1360, height: 950 });
  }

  await page.goto(base + "/editorial-channel-qa?view=strategist");
  await page.getByRole("button", { name: "Novo conteúdo" }).click();
  const editor = page.getByRole("dialog", { name: "Editor de conteúdo" });
  const channelSelect = editor.getByRole("combobox", { name: "Canal do conteúdo", exact: true });
  await channelSelect.waitFor();
  assert.equal(await channelSelect.locator("option").count(), 18);
  await editor.getByLabel("Título *", { exact: true }).fill("Criativo pago de homologação");
  await channelSelect.selectOption("Tráfego pago");
  const month = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date()));
  await editor.getByLabel("Data de publicação *", { exact: true }).fill(month + "-21");
  await editor.getByLabel("Resumo da ideia *", { exact: true }).fill("Validar uma peça sintética.");
  await editor.getByLabel("Objetivo do conteúdo *", { exact: true }).fill("Validar a seleção e o compartilhamento.");
  await editor.getByLabel("Compartilhar conteúdo no Portal do Cliente").check();
  await editor.getByRole("button", { name: "Salvar conteúdo" }).click();
  const newCard = page.locator(".rv-ui3-calendar-entry").filter({ hasText: "Criativo pago de homologação" });
  await checkCalendar(newCard, editorialChannels.at(-1));
  assert.ok(writes[0].data.editorialCalendar.some(item => item.title === "Criativo pago de homologação" && item.channel === "Tráfego pago" && item.visibleToClient));
  await page.goto(base + "/editorial-channel-qa?view=client");
  await checkCalendar(newCard, editorialChannels.at(-1));

  await page.goto(base + "/editorial-channel-qa?view=strategist");
  const subject = page.locator(".rv-ui3-calendar-entry").filter({ hasText: "Criativo pago de homologação" });
  await subject.click();
  await page.getByRole("button", { name: "Editar conteúdo e situação" }).click();
  await channelSelect.selectOption("Instagram");
  await editor.getByRole("button", { name: "Salvar conteúdo" }).click();
  await checkCalendar(newCard, editorialChannels[0]);
  assert.ok(writes[1].data.editorialCalendar.some(item => item.title === "Criativo pago de homologação" && item.channel === "Instagram"));

  await page.goto(base + "/editorial-channel-qa?view=mini");
  await choose(editorialChannels.at(-1));
  const mini = page.getByRole("region", { name: "Calendário editorial resumido" });
  const miniCard = mini.getByRole("button", { name: /Tráfego pago · Conteúdo sintético/ });
  await checkCalendar(miniCard, editorialChannels.at(-1));
  await miniCard.click();
  assert.equal(await page.getByRole("status").textContent(), "channel-17");
  await screenshot("cliente-minicalendario.png");
  assert.deepEqual(errors, []);
  console.log("18 canais por portal, calendário, lista, popover, mobile, minicalendário e cadastro/edição sintéticos aprovados.");
} finally {
  await browser.close();
}
