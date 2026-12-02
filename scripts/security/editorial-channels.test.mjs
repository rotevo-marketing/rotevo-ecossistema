import assert from "node:assert/strict";
import test from "node:test";
import { editorialChannels, editorialChannelTone, getEditorialChannel, getEditorialChannelFilters } from "../../src/lib/editorial/channels.ts";
import { projectForClient } from "../../src/lib/security/projectForClient.ts";

const luminance = hex => hex.slice(1).match(/../g)
  .map(pair => parseInt(pair, 16) / 255)
  .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);

function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

test("all 18 editorial channels render accessible text and icons on their respective backgrounds", () => {
  assert.equal(editorialChannels.length, 18);
  assert.equal(new Set(editorialChannels.map(channel => channel.value)).size, 18);
  assert.equal(new Set(editorialChannels.map(channel => channel.icon)).size, 18);
  for (const channel of editorialChannels) {
    assert.equal(getEditorialChannel(channel.value), channel);
    assert.equal(getEditorialChannel(channel.label), channel);
    assert.ok(contrast(channel.color, channel.background) >= 3, channel.label);
    assert.ok(contrast(editorialChannelTone(channel).color, channel.background) >= 4.5, channel.label);
  }
  assert.deepEqual(getEditorialChannel("Tráfego pago"), {
    value: "Tráfego pago", label: "Tráfego pago", icon: "rocket", color: "#6941C6", background: "#E6E0FD",
  });
});

test("principal filters stay visible and additional or legacy channels appear only when used", () => {
  const { primary, additional } = getEditorialChannelFilters(["instagram ", " X (Twitter) ", "X", " canal legado ", "", "trafego pago"]);
  assert.deepEqual(primary.map(channel => channel.value), ["Facebook", "Instagram", "LinkedIn", "TikTok", "YouTube", "Tráfego pago"]);
  assert.deepEqual(additional.map(channel => channel.value), ["canal legado", "X"]);
  assert.equal(getEditorialChannel(" Site ou blog ").value, "Site/Blog");
  assert.equal(getEditorialChannel("canal legado").icon, "link");
});

test("the client projection preserves shared paid traffic and hides private or archived content", () => {
  const publicItem = { id: "shared", title: "Conteúdo sintético", channel: "Tráfego pago", status: "awaiting_client", version: "02", visibleToClient: true };
  const project = projectForClient({
    id: "p1", title: "Projeto sintético", slug: "sintetico", description: null, status: "draft", updated_at: "",
    data: { editorialCalendar: [publicItem, { ...publicItem, id: "private", visibleToClient: false }, { ...publicItem, id: "archived", archivedAt: "2026-12-01" }] },
  });
  assert.deepEqual(project.data.editorialCalendar, [publicItem]);
});
